import { useMemo, useState } from "react";
import type { HeatmapDay } from "../../types/garden";

export interface HeatmapGridProps {
  readonly days: readonly HeatmapDay[];
  readonly compact?: boolean;
}

const LEVEL_CLASSES = [
  "bg-zinc-100 dark:bg-zinc-800/70",
  "bg-emerald-200/70 dark:bg-emerald-900/50",
  "bg-emerald-300/80 dark:bg-emerald-700/60",
  "bg-emerald-500/80 dark:bg-emerald-500/70",
  "bg-emerald-600 dark:bg-emerald-400",
] as const;

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;

function levelFor(count: number): number {
  if (count <= 0) {
    return 0;
  }
  if (count === 1) {
    return 1;
  }
  if (count === 2) {
    return 2;
  }
  if (count === 3) {
    return 3;
  }
  return 4;
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

export function HeatmapGrid({ days, compact = false }: HeatmapGridProps) {
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const columns = useMemo(() => {
    const cells = days.slice(compact ? -84 : -364);
    const padded: Array<HeatmapDay | null> = [];
    if (cells.length > 0) {
      const firstDay = new Date(`${cells[0].date}T00:00:00`).getDay();
      const offset = firstDay === 0 ? 6 : firstDay - 1;
      padded.push(...Array.from({ length: offset }, () => null));
    }
    padded.push(...cells);
    while (padded.length % 7 !== 0) {
      padded.push(null);
    }
    const result: Array<Array<HeatmapDay | null>> = [];
    for (let index = 0; index < padded.length; index += 7) {
      result.push(padded.slice(index, index + 7));
    }
    return result;
  }, [compact, days]);

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 gap-2">
        {!compact && (
          <div className="grid shrink-0 grid-rows-7 gap-[3px] pt-px text-[10px] leading-none text-zinc-400 dark:text-zinc-600">
            {WEEKDAYS.map((day) => (
              <span key={day} className="flex h-3 items-center">
                {day}
              </span>
            ))}
          </div>
        )}
        <div className="flex min-w-0 flex-1 gap-[3px] overflow-hidden">
          {columns.map((column, columnIndex) => (
            <div key={columnIndex} className="grid h-fit min-w-0 flex-1 grid-rows-7 gap-[3px]">
              {column.map((day, rowIndex) => {
                if (!day) {
                  return <span key={`empty-${rowIndex}`} className="h-3 rounded-[2px]" />;
                }
                const isActive = activeDate === day.date;
                return (
                  <div key={day.date} className="relative flex h-3 items-center justify-center">
                    <span
                      role="img"
                      tabIndex={0}
                      aria-label={`${day.date}，${day.articles + day.memos} 条记录`}
                      onMouseEnter={() => setActiveDate(day.date)}
                      onMouseLeave={() => setActiveDate(null)}
                      onFocus={() => setActiveDate(day.date)}
                      onBlur={() => setActiveDate(null)}
                      className={`block h-3 w-full rounded-[2px] outline-none ring-emerald-500/50 transition-transform duration-150 hover:scale-125 focus:ring-2 ${
                        LEVEL_CLASSES[levelFor(day.count)]
                      }`}
                    />
                    {isActive && (
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-black/[0.08] bg-white px-2.5 py-1.5 text-[11px] text-zinc-600 shadow-lg dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-300">
                        <span className="font-mono tabular-nums">{formatDate(day.date)}</span>
                        <span className="mx-1 text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="font-mono tabular-nums">{day.articles + day.memos}</span> 条
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-400 dark:text-zinc-600">
        <span className="font-mono tabular-nums">
          {days.slice(compact ? -84 : -364).reduce((sum, day) => sum + day.count, 0)} 次记录
        </span>
        <span className="flex items-center gap-1">
          少
          {LEVEL_CLASSES.map((level, index) => (
            <span key={index} className={`h-2.5 w-2.5 rounded-[2px] ${level}`} />
          ))}
          多
        </span>
      </div>
    </div>
  );
}

export default HeatmapGrid;
