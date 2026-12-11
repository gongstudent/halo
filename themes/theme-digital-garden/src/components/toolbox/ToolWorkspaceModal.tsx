import { lazy, Suspense, useEffect, useRef } from "react";
import { ShieldCheck, X } from "lucide-react";
import type { ToolItem } from "../../types/garden";
import { ViewLoadingFallback } from "../common/ViewLoadingFallback";

const JsonFormatterTool = lazy(() => import("./JsonFormatterTool"));
const LlmHealthCheckTool = lazy(() => import("./LlmHealthCheckTool"));
const TextDiffTool = lazy(() => import("./TextDiffTool"));

export interface ToolWorkspaceModalProps {
  readonly tool: ToolItem | null;
  readonly onClose: () => void;
  readonly onNotify: (message: string) => void;
  readonly enableLlmProxy: boolean;
}

const CATEGORY_LABEL: Record<ToolItem["category"], string> = {
  开发调试: "开发调试",
  文本处理: "文本处理",
  效率换算: "效率换算",
  "AI 辅助": "AI 辅助",
};

function renderTool(
  tool: ToolItem,
  onNotify: (message: string) => void,
  enableLlmProxy: boolean,
) {
  switch (tool.interactiveId) {
    case "json-formatter":
      return <JsonFormatterTool onNotify={onNotify} />;
    case "llm-health-check":
      return <LlmHealthCheckTool onNotify={onNotify} enableLlmProxy={enableLlmProxy} />;
    case "text-diff":
      return <TextDiffTool onNotify={onNotify} />;
    default:
      return (
        <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-10 text-center">
          <p className="text-sm text-[var(--text-secondary)]">这个工具的交互版本正在路上。</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            现阶段可以把它收藏到工具箱，上线后会第一时间出现在这里。
          </p>
        </div>
      );
  }
}

export function ToolWorkspaceModal({
  tool,
  onClose,
  onNotify,
  enableLlmProxy,
}: ToolWorkspaceModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!tool) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    // Reserve the removed scrollbar's width before disabling body scroll so the
    // sticky header and card grid never reflow horizontally on open/close.
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }
    window.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [tool, onClose]);

  if (!tool) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${tool.name} 工作区`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/65 p-3 dark:bg-black/75 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-xl shadow-zinc-950/15 [contain:layout_style] sm:max-h-[calc(100dvh-3rem)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {tool.name}
              </h3>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                {CATEGORY_LABEL[tool.category]}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{tool.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-[var(--accent)]/10 px-2.5 py-1 text-[10px] font-medium text-[var(--accent)] sm:inline-flex">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              本地处理 · 不上传
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="关闭工具"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <Suspense fallback={<ViewLoadingFallback label="正在加载工具" compact />}>
            {renderTool(tool, onNotify, enableLlmProxy)}
          </Suspense>
        </div>
      </div>
    </div>
  );
}

export default ToolWorkspaceModal;
