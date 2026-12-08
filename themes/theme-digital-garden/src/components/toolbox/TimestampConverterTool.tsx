import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Clock } from "lucide-react";
import { CopyButton } from "./CopyButton";
import { ToolFrame } from "./ToolFrame";

export interface TimestampConverterToolProps {
  readonly onNotify: (message: string) => void;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatLocal(ms: number): string {
  const d = new Date(ms);
  const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} · ${weekday}`;
}

/** Human-friendly relative time in Chinese, e.g. “3 天前” / “2 小时后”. */
function relative(ms: number, nowMs: number): string {
  const diff = ms - nowMs;
  const abs = Math.abs(diff);
  const future = diff > 0;
  const unit = (value: number, label: string) =>
    `${value} ${label}${future ? "后" : "前"}`;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) {
    return future ? "即将到来" : "刚刚";
  }
  if (abs < hour) {
    return unit(Math.round(abs / minute), "分钟");
  }
  if (abs < day) {
    return unit(Math.round(abs / hour), "小时");
  }
  if (abs < 30 * day) {
    return unit(Math.round(abs / day), "天");
  }
  if (abs < 365 * day) {
    return unit(Math.round(abs / (30 * day)), "个月");
  }
  return unit(Math.round(abs / (365 * day)), "年");
}

/** Parse a timestamp (seconds or ms), an ISO string, or a `YYYY-MM-DD HH:mm[:ss]` string. */
function interpret(raw: string): { ms: number; unit: string } | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }
  if (/^-?\d+$/.test(text)) {
    const n = Number(text);
    // Heuristic: anything below year 2100 in seconds is treated as seconds.
    const isSeconds = Math.abs(n) < 100_000_000_000;
    const ms = isSeconds ? n * 1000 : n;
    return Number.isFinite(ms) ? { ms, unit: isSeconds ? "秒" : "毫秒" } : null;
  }
  const normalized = text.includes("T") || text.includes("-") ? text : text.replace(" ", "T");
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : { ms, unit: "日期" };
}

export function TimestampConverterTool({ onNotify }: TimestampConverterToolProps) {
  const [now, setNow] = useState(() => Date.now());
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dateInput, setDateInput] = useState(() => toLocalInput(Date.now()));

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parsed = useMemo(() => interpret(input), [input]);
  const dateMs = useMemo(() => {
    const ms = Date.parse(dateInput);
    return Number.isNaN(ms) ? null : ms;
  }, [dateInput]);

  const iso = parsed ? new Date(parsed.ms).toISOString() : "";
  const utcLabel = parsed ? new Date(parsed.ms).toUTCString() : "";

  const stampNow = (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-3">
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
        </span>
        实时时钟
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-sm tabular-nums text-[var(--text-primary)]">
        <span>
          <span className="text-[var(--text-muted)]">秒</span>{" "}
          {Math.floor(now / 1000)}
        </span>
        <span>
          <span className="text-[var(--text-muted)]">毫秒</span> {now}
        </span>
        <span className="hidden text-[var(--text-secondary)] sm:inline">{formatLocal(now)}</span>
      </div>
    </div>
  );

  const applyNow = (): void => {
    setInput(String(Math.floor(Date.now() / 1000)));
    setDateInput(toLocalInput(Date.now()));
    onNotify("已填入当前时间");
  };

  return (
    <div className="flex flex-col gap-4">
      {stampNow}

      <div className="grid gap-4 md:grid-cols-2">
        <ToolFrame
          title="时间戳 → 日期"
          hint={parsed ? `识别为${parsed.unit}` : "支持秒 / 毫秒 / ISO"}
          error={input && !parsed ? "无法识别的时间戳格式" : null}
          actions={
            <>
              <button
                type="button"
                onClick={applyNow}
                className="h-8 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
              >
                现在
              </button>
              <CopyButton
                value={parsed ? String(parsed.ms) : ""}
                label="复制毫秒"
                disabled={!parsed}
                onCopied={() => onNotify("毫秒时间戳已复制")}
              />
            </>
          }
        >
          <div className="flex items-center gap-2 px-3 py-2.5">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              inputMode="numeric"
              aria-label="Unix 时间戳"
              placeholder="例如 1767254400"
              className="min-w-0 flex-1 bg-transparent font-mono text-sm tabular-nums text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
            <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          </div>
          {parsed && (
            <dl className="grid gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/60 px-3 py-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">本地</dt>
                <dd className="font-mono tabular-nums text-[var(--text-primary)]">{formatLocal(parsed.ms)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">ISO 8601</dt>
                <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{iso}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">UTC</dt>
                <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{utcLabel}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">相对</dt>
                <dd className="text-[var(--accent)]">{relative(parsed.ms, now)}</dd>
              </div>
            </dl>
          )}
        </ToolFrame>

        <ToolFrame
          title="日期 → 时间戳"
          hint="本地时区"
          error={dateInput && dateMs === null ? "无法识别的日期" : null}
          actions={
            <CopyButton
              value={dateMs === null ? "" : String(Math.floor(dateMs / 1000))}
              label="复制秒"
              disabled={dateMs === null}
              onCopied={() => onNotify("秒级时间戳已复制")}
            />
          }
        >
          <div className="flex items-center gap-2 px-3 py-2.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              type="datetime-local"
              step={1}
              value={dateInput}
              onChange={(event) => setDateInput(event.target.value)}
              aria-label="本地日期时间"
              className="min-w-0 flex-1 bg-transparent font-mono text-sm tabular-nums text-[var(--text-primary)] outline-none [color-scheme:light] dark:[color-scheme:dark]"
            />
          </div>
          {dateMs !== null && (
            <dl className="grid gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/60 px-3 py-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Unix 秒</dt>
                <dd className="font-mono tabular-nums text-[var(--text-primary)]">{Math.floor(dateMs / 1000)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Unix 毫秒</dt>
                <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{dateMs}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">ISO 8601</dt>
                <dd className="font-mono tabular-nums text-[var(--text-secondary)]">{new Date(dateMs).toISOString()}</dd>
              </div>
            </dl>
          )}
        </ToolFrame>
      </div>
    </div>
  );
}

export default TimestampConverterTool;
