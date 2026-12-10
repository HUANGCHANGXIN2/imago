/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 LocaleStrings 与 src/hooks/usePortfolioState.ts 的 formatFilterHash
 * [OUTPUT]: 导出 FilterBar 组件，渲染与 URL hash (#prompt / #tag=xxx / #video) 同步的筛选胶囊条
 * [POS]: src/components 的分类筛选器，紧随页头标题之后
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LocaleStrings } from '@/types/portfolio';
import { formatFilterHash } from '@/hooks/usePortfolioState';

interface FilterBarProps {
  activeFilter: string;
  tagOrder: string[];
  locale: LocaleStrings;
  onSelectFilter: (filterKey: string) => void;
}

export function FilterBar({
  activeFilter,
  tagOrder,
  locale,
  onSelectFilter,
}: FilterBarProps) {
  const chips = [
    { key: 'all', label: locale.f_all },
    { key: 'prompt', label: locale.f_prompt },
    ...tagOrder.map((tag) => ({
      key: tag,
      label: locale.tags?.[tag]?.name ?? tag,
    })),
    { key: 'video', label: locale.f_video },
  ];

  return (
    <nav className="sl-filters" aria-label="Filter works">
      <ul className="sl-filter-list">
        {chips.map((chip) => {
          const isActive = activeFilter === chip.key;
          const href = formatFilterHash(chip.key) || '#';
          return (
            <li key={chip.key} className="sl-filter-item">
              <a
                href={href}
                className={`sl-chip${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectFilter(chip.key);
                }}
              >
                <span className="sl-chip-label">{chip.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
