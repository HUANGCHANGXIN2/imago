/**
 * [INPUT]: 依赖 @tailwindcss/postcss 插件
 * [OUTPUT]: 导出 PostCSS 配置供 Next.js 编译 Tailwind CSS v4
 * [POS]: 样式管线根配置，衔接 src/app/globals.css 与构建工具链
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};

export default config;
