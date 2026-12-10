/**
 * [INPUT]: 依赖 @neondatabase/serverless 与环境变量 DATABASE_URL
 * [OUTPUT]: 导出 getNeonSql 客户端工厂、isNeonConfigured 判定函数与 withNeonRetry 瞬态网络重试包装器
 * [POS]: src/lib 的数据库连接边界，未配置 DATABASE_URL 时返回 null 触发本地 JSON 回退，并自动吸收 TLS/socket 瞬态重置
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

let cachedSql: NeonQueryFunction<false, false> | null = null;
let cachedUrl: string | null = null;

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EPIPE',
  'ENETUNREACH',
  'EAI_AGAIN',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

function isTransientNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    code?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  if (typeof err.code === 'string' && TRANSIENT_ERROR_CODES.has(err.code)) {
    return true;
  }
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  if (
    msg.includes('fetch failed') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('socket disconnected') ||
    msg.includes('tls connection') ||
    msg.includes('connection terminated') ||
    msg.includes('network')
  ) {
    return true;
  }
  if (err.cause && err.cause !== error) {
    return isTransientNetworkError(err.cause);
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isNeonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getNeonSql(): NeonQueryFunction<false, false> | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!cachedSql || cachedUrl !== url) {
    cachedSql = neon(url);
    cachedUrl = url;
  }
  return cachedSql;
}

export async function withNeonRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 4
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !isTransientNetworkError(error)) {
        throw error;
      }
      // Exponential backoff: 200ms -> 400ms -> 800ms
      const delayMs = 200 * 2 ** (attempt - 1);
      await sleep(delayMs);
    }
  }
  throw lastError;
}
