module: db/
level: L2
parent: ../CLAUDE.md
members:
  schema.sql: Neon Postgres 关系表契约，定义 works 与双语 work_prompts（prompt_zh/prompt_en/prompt_source 及幂等 ADD COLUMN IF NOT EXISTS 迁移）、GIN/复合索引及 Neon Auth RLS 策略模板
protocol: 变更时更新此头部，然后检查 CLAUDE.md
