import { useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Copy, Eraser, Sparkles } from "lucide-react";
import { copyText } from "./toolboxUtils";
import {
  computeDiff,
  formatUnifiedDiff,
  type DiffCompareMode,
  type DiffRow,
  type PreparedSide,
} from "./textDiff";

export interface TextDiffToolProps {
  readonly onNotify: (message: string) => void;
}

const SAMPLE_LEFT = JSON.stringify(
  {
    model: "gpt-4o-mini",
    usage: { prompt_tokens: 18, completion_tokens: 12, total_tokens: 30 },
    choices: [{ index: 0, message: { role: "assistant", content: "OK" }, finish_reason: "stop" }],
    id: "chatcmpl-v1",
  },
  null,
  2,
);

const SAMPLE_RIGHT = JSON.stringify(
  {
    id: "chatcmpl-v2",
    model: "gpt-4.1-mini",
    choices: [{ finish_reason: "stop", index: 0, message: { role: "assistant", content: "OK!" } }],
    usage: { total_tokens: 34, prompt_tokens: 18, completion_tokens: 16 },
    system_fingerprint: "fp_abc123",
  },
  null,
  2,
);

function sideStatusBadge(side: PreparedSide, hasText: boolean) {
  if (!hasText) {
    return null;
  }
  if (side.isJson) {
    return (
      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
        JSON 有效
      </span>
    );
  }
  if (side.jsonError) {
    return (
      <span
        title={side.jsonError}
        className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400"
      >
        非合法 JSON · 按文本对比
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
      纯文本
    </span>
  );
}

function renderRowSegments(row: DiffRow) {
  if (!row.segments || row.segments.length === 0) {
    return row.text || " ";
  }
  return row.segments.map((seg, index) =>
    seg.changed ? (
      <mark
        key={index}
        className={`rounded-sm px-0.5 text-inherit ${
          row.kind === "add"
            ? "bg-emerald-500/30 dark:bg-emerald-500/35"
            : "bg-rose-500/30 dark:bg-rose-500/35"
        }`}
      >
        {seg.text}
      </mark>
    ) : (
      <span key={index}>{seg.text}</span>
    ),
  );
}

export function TextDiffTool({ onNotify }: TextDiffToolProps) {
  const [leftText, setLeftText] = useState(SAMPLE_LEFT);
  const [rightText, setRightText] = useState(SAMPLE_RIGHT);
  const [mode, setMode] = useState<DiffCompareMode>("auto");
  const [sortJsonKeys, setSortJsonKeys] = useState(true);
  const [formatJson, setFormatJson] = useState(true);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);

  const summary = useMemo(
    () =>
      computeDiff(leftText, rightText, {
        mode,
        sortJsonKeys,
        formatJson,
        ignoreWhitespace,
      }),
    [leftText, rightText, mode, sortJsonKeys, formatJson, ignoreWhitespace],
  );

  const visibleRows = useMemo(
    () => (onlyChanges ? summary.rows.filter((row) => row.kind !== "equal") : summary.rows),
    [onlyChanges, summary.rows],
  );

  const hasContent = Boolean(leftText.trim() || rightText.trim());
  const identical = hasContent && summary.added === 0 && summary.removed === 0;

  const swapSides = (): void => {
    setLeftText(rightText);
    setRightText(leftText);
    onNotify("已交换左右对比内容");
  };

  const loadSample = (): void => {
    setLeftText(SAMPLE_LEFT);
    setRightText(SAMPLE_RIGHT);
    setMode("auto");
    setSortJsonKeys(true);
    setFormatJson(true);
    onNotify("已载入模型返回 JSON 对比示例");
  };

  const clearAll = (): void => {
    setLeftText("");
    setRightText("");
  };

  const handleCopyUnified = async (): Promise<void> => {
    if (!hasContent) {
      onNotify("没有可复制的对比结果");
      return;
    }
    if (await copyText(formatUnifiedDiff(summary.rows))) {
      onNotify("Unified Diff 已复制到剪贴板");
    }
  };

  const actionButtonClass =
    "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]";

  return (
    <div className="flex flex-col gap-3">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5">
            {(
              [
                { id: "auto", label: "自动识别" },
                { id: "json", label: "JSON 结构" },
                { id: "text", label: "纯文本" },
              ] as const
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={sortJsonKeys}
              onChange={(event) => setSortJsonKeys(event.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            JSON 按键排序
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={formatJson}
              onChange={(event) => setFormatJson(event.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            JSON 展开缩进
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(event) => setIgnoreWhitespace(event.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            忽略空白差异
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={swapSides} className={actionButtonClass}>
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            交换左右
          </button>
          <button type="button" onClick={loadSample} className={actionButtonClass}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            载入示例
          </button>
          <button type="button" onClick={clearAll} className={actionButtonClass}>
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            清空
          </button>
        </div>
      </div>

      {/* Dual input editors */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3 py-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">基准内容（左侧 / Original）</span>
            {sideStatusBadge(summary.leftMeta, Boolean(leftText.trim()))}
          </div>
          <textarea
            value={leftText}
            onChange={(event) => setLeftText(event.target.value)}
            placeholder="贴入原始 JSON、配置或文本…"
            aria-label="基准内容"
            spellCheck={false}
            rows={8}
            className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-5 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3 py-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">对比内容（右侧 / Modified）</span>
            {sideStatusBadge(summary.rightMeta, Boolean(rightText.trim()))}
          </div>
          <textarea
            value={rightText}
            onChange={(event) => setRightText(event.target.value)}
            placeholder="贴入新版 JSON、配置或文本…"
            aria-label="对比内容"
            spellCheck={false}
            rows={8}
            className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-5 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* Diff output header + summary */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-[var(--text-primary)]">差异结果</span>
            {identical ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                两边内容完全一致
              </span>
            ) : (
              <>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  +{summary.added} 新增
                </span>
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-400">
                  -{summary.removed} 删除
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {summary.equal} 行相同
                </span>
              </>
            )}
            {summary.truncated && (
              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                差异矩阵过大，已切换精简块对比
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={onlyChanges}
                onChange={(event) => setOnlyChanges(event.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
              />
              仅看差异行
            </label>
            <button type="button" onClick={() => void handleCopyUnified()} className={actionButtonClass}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              复制 Diff
            </button>
          </div>
        </div>

        <div className="max-h-96 overflow-auto font-mono text-xs leading-5">
          {!hasContent ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              在上方贴入两段 JSON 或文本内容，差异会实时高亮显示在这里。
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-emerald-600 dark:text-emerald-400">
              当前没有差异行（如启用了「JSON 按键排序」，键顺序变化已自动忽略）。
            </div>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {visibleRows.map((row, idx) => {
                  const rowBg =
                    row.kind === "add"
                      ? "bg-emerald-500/[0.08] text-emerald-950 dark:bg-emerald-500/[0.12] dark:text-emerald-100"
                      : row.kind === "remove"
                        ? "bg-rose-500/[0.08] text-rose-950 dark:bg-rose-500/[0.12] dark:text-rose-100"
                        : "text-[var(--text-secondary)]";
                  const marker = row.kind === "add" ? "+" : row.kind === "remove" ? "-" : " ";
                  return (
                    <tr key={idx} className={rowBg}>
                      <td className="w-10 select-none border-r border-[var(--border-hairline)]/60 px-2 py-0.5 text-right text-[10px] text-[var(--text-muted)]">
                        {row.leftLine ?? ""}
                      </td>
                      <td className="w-10 select-none border-r border-[var(--border-hairline)]/60 px-2 py-0.5 text-right text-[10px] text-[var(--text-muted)]">
                        {row.rightLine ?? ""}
                      </td>
                      <td className="w-5 select-none px-1.5 py-0.5 text-center font-bold opacity-80">
                        {marker}
                      </td>
                      <td className="whitespace-pre-wrap break-all px-2 py-0.5">
                        {renderRowSegments(row)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default TextDiffTool;
