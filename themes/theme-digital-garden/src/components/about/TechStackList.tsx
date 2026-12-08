import type { TechStackGroup } from "../../types/garden";

export interface TechStackListProps {
  readonly groups: readonly TechStackGroup[];
}

/** Grouped chips; each chip reveals a proficiency note as a CSS tooltip on hover/focus. */
export function TechStackList({ groups }: TechStackListProps) {
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => (
        <div key={group.title}>
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {group.title}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {group.items.map((item) => (
              <span
                key={item.name}
                tabIndex={0}
                className="group relative inline-flex cursor-default items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
              >
                {item.name}
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-max max-w-[220px] -translate-x-1/2 translate-y-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-center text-[11px] leading-relaxed text-[var(--text-secondary)] opacity-0 shadow-lg shadow-zinc-950/10 transition-all duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                >
                  {item.note}
                </span>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default TechStackList;
