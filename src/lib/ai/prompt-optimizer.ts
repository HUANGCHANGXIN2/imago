/**
 * [INPUT]: 依赖 node:crypto、src/lib/ai/models.ts、src/lib/generation-store.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 optimizePrompt 多供应商提示词优化引擎（支持 OpenAI 兼容 / Gemini / 火山方舟 / 内置摄影结构化沙箱引擎，产出双语 promptZh & promptEn 并自动落库 prompt_revisions）
 * [POS]: src/lib/ai 的提示词精炼层，被 POST /api/prompts/optimize 调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import crypto from 'node:crypto';
import { pickProviderForLlm } from '@/lib/ai/models';
import { savePromptRevision } from '@/lib/generation-store';
import type {
  AiProviderId,
  GenerationMediaType,
  PromptOptimizeRequest,
  PromptOptimizeResult,
  PromptStylePreset,
} from '@/types/studio';

interface LlmOptimizedPayload {
  promptZh: string;
  promptEn: string;
  rationale: string;
}

const PRESET_GUIDANCE: Record<
  PromptStylePreset,
  { zh: string; en: string; lensZh: string; lensEn: string; lightZh: string; lightEn: string }
> = {
  editorial: {
    zh: '杂志大片写实人像，克制高级的自然肤质纹理、清晰眼神光与考究服装层次',
    en: 'high-fashion editorial realism, authentic skin texture with micro-pores, crisp catchlights, refined wardrobe layering',
    lensZh: '85mm f/1.4 定焦人像镜头，浅景深自然虚化',
    lensEn: '85mm f/1.4 prime portrait lens, creamy shallow depth of field',
    lightZh: '柔和侧逆自然窗光，细腻暗部过渡与低饱和中性影调',
    lightEn: 'soft side-back natural window light, subtle shadow roll-off, restrained neutral palette',
  },
  film: {
    zh: '35mm 胶片复古摄影，细腻银盐颗粒、柔和光晕与怀旧情绪氛围',
    en: '35mm analog film photography, fine silver-halide grain, gentle highlight halation, nostalgic candid atmosphere',
    lensZh: '50mm f/1.8 经典胶片标头，略带自然暗角',
    lensEn: '50mm f/1.8 vintage prime lens, subtle organic vignetting',
    lightZh: '黄昏暖冷交界自然光，Kodak Portra 400 质感色彩过渡',
    lightEn: 'twilight golden-to-cool ambient light, Kodak Portra 400 organic tonal curve',
  },
  cinematic: {
    zh: '电影宽银幕叙事质感，强空间纵深与克制明暗对比',
    en: 'anamorphic cinema still aesthetic, deep atmospheric depth, sculpted chiaroscuro contrast',
    lensZh: '40mm 变形宽银幕电影镜头，细腻焦外光斑',
    lensEn: '40mm anamorphic cinema lens, delicate oval bokeh',
    lightZh: '实用环境光源与体积光束，冷暖双色电影调色',
    lightEn: 'motivated practical lighting with subtle volumetric haze, cinema-grade color grading',
  },
  minimal: {
    zh: '极简建筑与静物工作室美学，大量留白与精准几何构图',
    en: 'minimalist studio editorial composition, generous negative space, crisp geometric balance',
    lensZh: '65mm 中画幅定焦，边缘锐利、畸变极低',
    lensEn: '65mm medium-format prime, edge-to-edge sharpness, zero distortion',
    lightZh: '均匀漫反射柔光箱，干净黑白灰阶与纯净材质反射',
    lightEn: 'diffused overhead softbox lighting, clean monochrome tonal ladder, pure material reflections',
  },
  motion: {
    zh: '电影级动态连贯运镜，自然微风发丝与环境动态细节',
    en: 'fluid cinema camera choreography, natural wind-swept hair and micro environmental motion',
    lensZh: '35mm 稳定器跟拍镜头，平滑焦点呼吸',
    lensEn: '35mm gimbal tracking lens, smooth focus breathing',
    lightZh: '流动光影与自然景深层次，24fps 真实动态模糊',
    lightEn: 'shifting natural light and atmospheric parallax, natural 24fps motion blur',
  },
};

function buildSystemPrompt(
  mediaType: GenerationMediaType,
  preset: PromptStylePreset
): string {
  const target =
    mediaType === 'video'
      ? 'AI video generation (emphasize subject motion, camera trajectory, pacing, lighting continuity, atmosphere)'
      : 'AI still photography generation (emphasize subject details, pose, wardrobe, lighting, lens focal length, composition, color grade)';

  return [
    'You are IMAGO Prompt Architect, an expert photography & cinematography prompt engineer.',
    `Target medium: ${target}.`,
    `Style direction: ${preset} (${PRESET_GUIDANCE[preset].en}).`,
    'Rewrite the user idea into a rich, production-ready bilingual prompt while preserving every original subject intent.',
    'Return strict JSON with exact keys: {"promptZh":"...","promptEn":"...","rationale":"..."} (no markdown fences).',
    'Keep rationale under 45 Chinese characters explaining what optical/lighting/composition details were elevated.',
  ].join('\n');
}

function parseJsonResponse(rawText: string): LlmOptimizedPayload | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1)) as Partial<LlmOptimizedPayload>;
    if (
      typeof parsed.promptZh === 'string' &&
      typeof parsed.promptEn === 'string' &&
      parsed.promptZh.trim() &&
      parsed.promptEn.trim()
    ) {
      return {
        promptZh: parsed.promptZh.trim(),
        promptEn: parsed.promptEn.trim(),
        rationale:
          typeof parsed.rationale === 'string' && parsed.rationale.trim()
            ? parsed.rationale.trim()
            : '补全了镜头焦段、光线层次与材质细节。',
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function callOpenAiCompatible(
  req: PromptOptimizeRequest,
  config: { apiKey: string; baseUrl: string; model: string }
): Promise<LlmOptimizedPayload> {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.65,
      messages: [
        { role: 'system', content: buildSystemPrompt(req.mediaType, req.stylePreset) },
        { role: 'user', content: req.prompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`LLM gateway error ${res.status}: ${body.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content ?? '';
  const parsed = parseJsonResponse(content);
  if (!parsed) {
    throw new Error('LLM returned non-JSON prompt payload');
  }
  return parsed;
}

async function callGeminiOptimizer(
  req: PromptOptimizeRequest,
  apiKey: string,
  model: string
): Promise<LlmOptimizedPayload> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(req.mediaType, req.stylePreset) }],
      },
      contents: [{ role: 'user', parts: [{ text: req.prompt }] }],
      generationConfig: {
        temperature: 0.65,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini error ${res.status}: ${body.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const parsed = parseJsonResponse(content);
  if (!parsed) {
    throw new Error('Gemini returned non-JSON prompt payload');
  }
  return parsed;
}

function runSandboxOptimizer(req: PromptOptimizeRequest): LlmOptimizedPayload {
  const clean = req.prompt.trim().replace(/\s+/g, ' ');
  const g = PRESET_GUIDANCE[req.stylePreset] ?? PRESET_GUIDANCE.editorial;
  const hasCjk = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(clean);

  if (req.mediaType === 'video') {
    const promptZh = [
      `${clean}。`,
      `画面风格：${g.zh}。`,
      `镜头调度：${g.lensZh}，镜头缓慢平滑推进，主体呼吸感与发丝衣摆自然微动，前景与背景呈细腻视差层次。`,
      `光影氛围：${g.lightZh}，24fps 电影级动态模糊，连续稳定无闪烁。`,
    ].join('');

    const subjectEn = hasCjk
      ? `Cinematic motion sequence depicting "${clean}"`
      : clean.replace(/[.。]+$/, '');

    const promptEn = [
      `${subjectEn}.`,
      `${g.en},`,
      `${g.lensEn}, slow controlled dolly-in camera movement with natural micro-motion in hair, fabric, and ambient atmosphere,`,
      `${g.lightEn}, smooth 24fps temporal coherence, photorealistic cinema grade.`,
    ].join(' ');

    return {
      promptZh,
      promptEn,
      rationale: '已补充运镜轨迹、24fps 动态连贯性、焦段与电影光影层次（沙箱结构化规则）。',
    };
  }

  const promptZh = [
    `${clean}。`,
    `美学质感：${g.zh}。`,
    `光学构图：${g.lensZh}，主体视觉重心清晰，前景适度留白与克制层次。`,
    `光线色调：${g.lightZh}，高动态范围细节丰富，自然肤质与织物纹理清晰可见。`,
  ].join('');

  const subjectEn = hasCjk
    ? `Photorealistic editorial photograph of "${clean}"`
    : clean.replace(/[.。]+$/, '');

  const promptEn = [
    `${subjectEn}.`,
    `${g.en},`,
    `${g.lensEn}, balanced editorial framing with deliberate negative space,`,
    `${g.lightEn}, crisp micro-textures, subtle tonal contrast, gallery-grade finish.`,
  ].join(' ');

  return {
    promptZh,
    promptEn,
    rationale: '已补充光学焦段、光线方向、材质细节与极简构图规范（沙箱结构化规则）。',
  };
}

export async function optimizePrompt(
  req: PromptOptimizeRequest
): Promise<PromptOptimizeResult> {
  const provider: AiProviderId = pickProviderForLlm();
  const revisionId = `rev_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();

  let model = 'imago-architect-sandbox';
  let output: LlmOptimizedPayload;
  let effectiveProvider: AiProviderId = provider;

  try {
    if (provider === 'openai-compatible') {
      const apiKey =
        process.env.IMAGO_LLM_API_KEY?.trim() ||
        process.env.OPENAI_API_KEY!.trim();
      const baseUrl =
        process.env.IMAGO_LLM_BASE_URL?.trim() ||
        process.env.OPENAI_BASE_URL?.trim() ||
        'https://api.openai.com/v1';
      model = process.env.IMAGO_LLM_MODEL?.trim() || 'gpt-4.1-mini';
      output = await callOpenAiCompatible(req, { apiKey, baseUrl, model });
    } else if (provider === 'volcengine') {
      const apiKey = process.env.VOLC_ARK_API_KEY!.trim();
      const baseUrl =
        process.env.VOLC_ARK_BASE_URL?.trim() ||
        'https://ark.cn-beijing.volces.com/api/v3';
      model = process.env.VOLC_ARK_LLM_MODEL?.trim() || 'doubao-1-5-pro-32k-250115';
      output = await callOpenAiCompatible(req, { apiKey, baseUrl, model });
    } else if (provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      model = process.env.GEMINI_TEXT_MODEL?.trim() || 'gemini-2.5-flash';
      output = await callGeminiOptimizer(req, apiKey, model);
    } else {
      output = runSandboxOptimizer(req);
    }
  } catch (err) {
    console.warn(
      '[imago] Live LLM prompt optimizer failed, degrading gracefully to sandbox:',
      err instanceof Error ? err.message : String(err)
    );
    effectiveProvider = 'sandbox';
    model = 'imago-architect-sandbox';
    output = runSandboxOptimizer(req);
  }

  const result: PromptOptimizeResult = {
    revisionId,
    mediaType: req.mediaType,
    stylePreset: req.stylePreset,
    provider: effectiveProvider,
    model,
    promptRaw: req.prompt.trim(),
    promptZh: output.promptZh,
    promptEn: output.promptEn,
    rationale: output.rationale,
    createdAt,
  };

  await savePromptRevision(result, req.sourceWorkSlug);
  return result;
}
