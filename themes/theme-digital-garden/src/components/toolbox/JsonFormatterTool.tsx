import { useMemo, useState } from "react";
import { Eraser, FileJson, Minimize2, WrapText } from "lucide-react";
import { CopyButton } from "./CopyButton";
import { ToolFrame } from "./ToolFrame";

export interface JsonFormatterToolProps {
  readonly onNotify: (message: string) => void;
}

export const JSON_SAMPLE = `{
  "name": "digital-garden",
  "version": "1.0.0",
  "private": true,
  "scripts": { "dev": "vite", "build": "tsc --noEmit && vite build" },
  "dependencies": {
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0"
  },
  "author": { "name": "林屿", "location": "南京" },
  "tags": ["Halo", "React", "TailwindCSS"],
  "enabled": true,
  "uptimeDays": null
}`;

type Indent = 2 | 4;

interface ParseOutcome {
  readonly ok: boolean;
  readonly output: string;
  readonly error?: string;
  readonly line?: number;
  readonly column?: number;
}

/** Extract `line`/`column` hints from a browser JSON SyntaxError message. */
function locateError(message: string): { line?: number; column?: number } {
  const lc = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lc) {
    return { line: Number(lc[1]), column: Number(lc[2]) };
  }
  const pos = message.match(/position\s+(\d+)/i);
  if (pos) {
    return { column: Number(pos[1]) };
  }
  return {};
}

/**
 * Fallback when the engine gives no position: walk the text tracking string
 * state and bracket depth so we can point at the most likely offending line.
 */
function guessPosition(source: string, message: string): { line: number; column: number } {
  const unexpected = message.match(/Unexpected token\s+'?([^'\s]+)'?/);
  const target = unexpected?.[1];
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  const pairs: Record<string, string> = { "{": "}", "[": "]" };
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{" || ch === "[") {
      stack.push(ch);
    } else if (ch === "}" || ch === "]") {
      const open = stack.pop();
      if (open !== undefined && pairs[open] !== ch) {
        return positionAt(source, i);
      }
    } else if (target && ch === target) {
      return positionAt(source, i);
    }
  }
  return positionAt(source, source.length - 1);
}

function positionAt(source: string, index: number): { line: number; column: number } {
  const upto = source.slice(0, Math.max(0, index));
  const line = (upto.match(/\n/g) ?? []).length + 1;
  const column = index - upto.lastIndexOf("\n");
  return { line, column };
}

function parse(source: string, indent: Indent, minify: boolean): ParseOutcome {
  if (!source.trim()) {
    return { ok: false, output: "", error: "请输入需要处理的 JSON 内容" };
  }
  try {
    const value: unknown = JSON.parse(source);
    return { ok: true, output: JSON.stringify(value, null, minify ? 0 : indent) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const located = locateError(message);
    const fallback = guessPosition(source, message);
    const line = located.line ?? fallback.line;
    const column = located.column ?? fallback.column;
    return {
      ok: false,
      output: "",
      error: `${message}（第 ${line} 行，第 ${column} 列）`,
      line,
      column,
    };
  }
}

export function JsonFormatterTool({ onNotify }: JsonFormatterToolProps) {
  const [source, setSource] = useState(JSON_SAMPLE);
  const [indent, setIndent] = useState<Indent>(2);
  const [minify, setMinify] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [result, setResult] = useState<ParseOutcome>(() => parse(JSON_SAMPLE, 2, false));

  const lines = useMemo(() => source.split("\n"), [source]);
  const errorLine = result.ok ? undefined : result.line;
  const lineCount = useMemo(() => result.output.split("\n").length, [result.output]);

  const run = (nextIndent: Indent, nextMinify: boolean, nextSource = source): void => {
    setIndent(nextIndent);
    setMinify(nextMinify);
    const outcome = parse(nextSource, nextIndent, nextMinify);
    setResult(outcome);
    if (outcome.ok) {
      onNotify(nextMinify ? "已压缩 JSON" : "已格式化 JSON");
    }
  };

  const loadSample = (): void => {
    setSource(JSON_SAMPLE);
    setResult(parse(JSON_SAMPLE, indent, minify));
  };

  const clear = (): void => {
    setSource("");
    setResult({ ok: false, output: "", error: undefined });
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ToolFrame
        title="输入"
        hint={`${lines.length} 行`}
        error={result.error}
        actions={
          <>
            <button
              type="button"
              onClick={loadSample}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              示例
            </button>
            <button
              type="button"
              onClick={clear}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              清空
            </button>
          </>
        }
      >
        <div className="flex max-h-[420px] min-h-[260px] overflow-auto">
          <div
            aria-hidden="true"
            className="select-none border-r border-[var(--border-hairline)] bg-[var(--bg-card)]/60 py-3 pl-3 pr-2 text-right text-xs leading-6 text-[var(--text-muted)]"
          >
            {lines.map((_, index) => (
              <div
                key={index}
                className={`font-mono-tabular px-1 ${
                  errorLine === index + 1
                    ? "rounded bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                    : ""
                }`}
              >
                {index + 1}
              </div>
            ))}
          </div>
          <textarea
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setResult(parse(event.target.value, indent, minify));
            }}
            spellCheck={false}
            aria-label="JSON 输入"
            placeholder='粘贴 JSON，例如 {"hello": "world"}'
            className={`min-h-[260px] flex-1 resize-none bg-transparent py-3 pr-3 pl-2 font-mono text-sm leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] ${
              wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"
            }`}
          />
        </div>
      </ToolFrame>

      <ToolFrame
        title="输出"
        hint={result.ok ? `${lineCount} 行` : "等待合法输入"}
        actions={
          <>
            <div
              role="radiogroup"
              aria-label="缩进"
              className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5"
            >
              {([2, 4] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={!minify && indent === size}
                  onClick={() => run(size, false)}
                  className={`h-7 rounded-md px-2.5 font-mono text-xs tabular-nums transition-colors ${
                    !minify && indent === size
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {size} 空格
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={minify}
                onClick={() => run(indent, true)}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs transition-colors ${
                  minify
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Minimize2 className="h-3 w-3" aria-hidden="true" />
                压缩
              </button>
            </div>
            <button
              type="button"
              onClick={() => setWrap((value) => !value)}
              aria-pressed={wrap}
              title="自动换行"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] transition-colors ${
                wrap ? "text-[var(--accent)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <WrapText className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <CopyButton
              value={result.output}
              disabled={!result.ok}
              onCopied={() => onNotify("JSON 已复制到剪贴板")}
            />
          </>
        }
      >
        <pre
          aria-label="JSON 输出"
          className={`max-h-[420px] min-h-[260px] overflow-auto py-3 pr-3 pl-3 font-mono text-sm leading-6 text-[var(--text-primary)] ${
            wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"
          }`}
        >
          {result.ok ? (
            <code>{result.output}</code>
          ) : (
            <span className="text-[var(--text-muted)]">格式化结果会显示在这里</span>
          )}
        </pre>
      </ToolFrame>
    </div>
  );
}

export default JsonFormatterTool;
