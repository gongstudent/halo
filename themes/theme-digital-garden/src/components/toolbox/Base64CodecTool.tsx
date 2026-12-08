import { useMemo, useState } from "react";
import { ArrowLeftRight, Eraser } from "lucide-react";
import { CopyButton } from "./CopyButton";
import { ToolFrame } from "./ToolFrame";

export interface Base64CodecToolProps {
  readonly onNotify: (message: string) => void;
}

type Mode = "base64" | "url";

/** UTF-8 safe Base64 encode (handles CJK & emoji without throwing). */
function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function decodeBase64(text: string): string {
  const binary = atob(text.replace(/\s+/g, ""));
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function Base64CodecTool({ onNotify }: Base64CodecToolProps) {
  const [mode, setMode] = useState<Mode>("base64");
  const [direction, setDirection] = useState<"encode" | "decode">("encode");
  const [input, setInput] = useState("你好，数字花园 🌿");
  const [error, setError] = useState<string | null>(null);

  const output = useMemo(() => {
    if (!input) {
      return "";
    }
    try {
      if (mode === "base64") {
        return direction === "encode" ? encodeBase64(input) : decodeBase64(input);
      }
      return direction === "encode" ? encodeURIComponent(input) : decodeURIComponent(input);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(
        direction === "decode"
          ? `解码失败：输入不是合法的 ${mode === "base64" ? "Base64" : "URL 编码"} 字符串`
          : `编码失败：${message}`,
      );
      return "";
    }
  }, [input, mode, direction]);

  const resolvedError = input && !output ? (error ?? "无法处理该输入") : null;

  const swap = (): void => {
    if (!output) {
      return;
    }
    setInput(output);
    setDirection((value) => (value === "encode" ? "decode" : "encode"));
    setError(null);
    onNotify("已互换输入与输出");
  };

  const switchMode = (next: Mode): void => {
    setMode(next);
    setError(null);
  };

  const modeLabel = mode === "base64" ? "Base64" : "URL 编码";
  const inputLabel = direction === "encode" ? "明文输入" : "编码输入";
  const outputLabel = direction === "encode" ? `${modeLabel} 输出` : "解码结果";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label="编码方式"
          className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5"
        >
          {(["base64", "url"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => switchMode(value)}
              className={`h-7 rounded-md px-2.5 text-xs transition-colors ${
                mode === value
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {value === "base64" ? "Base64" : "URL"}
            </button>
          ))}
        </div>
        <div
          role="radiogroup"
          aria-label="方向"
          className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5"
        >
          {(["encode", "decode"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={direction === value}
              onClick={() => {
                setDirection(value);
                setError(null);
              }}
              className={`h-7 rounded-md px-2.5 text-xs transition-colors ${
                direction === value
                  ? "bg-[var(--text-primary)] text-[var(--bg-card)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {value === "encode" ? "编码" : "解码"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={swap}
          disabled={!output}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-secondary)] transition-all hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          互换
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ToolFrame
          title={inputLabel}
          hint={mode === "base64" ? "UTF-8 安全" : "encodeURIComponent"}
          actions={
            <button
              type="button"
              onClick={() => setInput("")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              清空
            </button>
          }
        >
          <textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setError(null);
            }}
            rows={8}
            spellCheck={false}
            aria-label={inputLabel}
            placeholder={direction === "encode" ? "输入要编码的文本" : "粘贴编码后的文本"}
            className="min-h-[200px] w-full resize-none bg-transparent p-3 font-mono text-sm leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </ToolFrame>

        <ToolFrame title={outputLabel} error={resolvedError}>
          <pre className="m-0 min-h-[200px] max-h-[360px] overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-sm leading-6 text-[var(--text-primary)]">
            {output || <span className="text-[var(--text-muted)]">结果会显示在这里</span>}
          </pre>
        </ToolFrame>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          {mode === "base64"
            ? "使用 TextEncoder 处理多字节字符，中文与 emoji 不会乱码。"
            : "等同于 JavaScript 的 encodeURIComponent / decodeURIComponent。"}
        </span>
        <CopyButton
          value={output}
          disabled={!output}
          onCopied={() => onNotify(`${modeLabel}结果已复制到剪贴板`)}
        />
      </div>
    </div>
  );
}

export default Base64CodecTool;
