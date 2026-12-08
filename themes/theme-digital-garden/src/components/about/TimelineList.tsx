import type { TimelineEvent } from "../../types/garden";

export interface TimelineListProps {
  readonly events: readonly TimelineEvent[];
}

/** Vertical milestone list with emerald nodes and a hairline spine. */
export function TimelineList({ events }: TimelineListProps) {
  return (
    <ol className="relative ml-2 border-l border-[var(--border-hairline)] pl-5">
      {events.map((event, index) => (
        <li key={`${event.year}-${index}`} className="relative pb-6 last:pb-0">
          <span
            aria-hidden="true"
            className="absolute top-1 -left-[25px] flex h-3 w-3 items-center justify-center rounded-full border-2 border-[var(--bg-card)] bg-[var(--accent)] ring-2 ring-[var(--accent)]/20"
          />
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent)]">
              {event.year}
            </span>
            <h4 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {event.title}
            </h4>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            {event.description}
          </p>
        </li>
      ))}
    </ol>
  );
}

export default TimelineList;
