/**
 * [INPUT]: 依赖 next/navigation 的 redirect
 * [OUTPUT]: 导出根路由页面，永久重定向至 /works 画廊入口
 * [POS]: src/app 的根路径入口页
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { redirect } from 'next/navigation';

export default function HomePage() {
  redirect('/works');
}
