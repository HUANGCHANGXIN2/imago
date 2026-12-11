/**
 * [INPUT]: 无外部模块依赖，纯几何内联 SVG 标志
 * [OUTPUT]: 导出 ImagoLogo 极简取景框几何图形组件
 * [POS]: src/components 的品牌图形原语，用于顶栏与页脚，不依赖任何外部图片资产
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

interface ImagoLogoProps {
  className?: string;
}

export function ImagoLogo({ className = 'h-5 w-5' }: ImagoLogoProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      <rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" />
    </svg>
  );
}
