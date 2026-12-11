module: scripts/
level: L2
parent: ../CLAUDE.md
members:
  crawl.mjs: 作品站全量采集与资源校验脚本，产出 data/site.json、works.json、design-spec.json、asset-manifest.json 与 public/assets/
  generate-lqip.mjs: 基于 sharp 按原始纵横比为全部作品封面生成 24px 宽 WebP 高斯模糊微缩占位清单 data/lqip-manifest.json
  merge-prompts.mjs: 双语提示词分片校验与原子合并脚本，校验 data/prompts-shards/ 8 份分片全覆盖 242 条作品并写入 data/works.json，支持 --dry-run
  migrate-neon.mjs: Neon Postgres 纯 DDL 幂等迁移脚本，执行 db/schema.sql 建表与索引并输出各表行数
  seed-neon.mjs: Neon Postgres 幂等灌库脚本，执行 db/schema.sql 并批量 Upsert 作品与双语提示词（prompt_zh/prompt_en/prompt_source），支持 --dry-run
  sync-cdn.mjs: Cloudflare R2 / S3 兼容对象存储幂等同步脚本，HEAD 跳过未变更文件并设不可变缓存，支持 --dry-run
  upload-drive.mjs: Google Drive 幂等目录构建与资源上传脚本，基于 gdrive CLI 上传全部资源并输出 data/drive-manifest.json
protocol: 变更时更新此头部，然后检查 CLAUDE.md
