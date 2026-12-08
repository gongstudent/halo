import { useEffect, useRef } from "react";
import {
  ArrowRight,
  Bookmark,
  File,
  FileText,
  Hash,
  Search,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import type {
  CommandCategory,
  CommandPaletteResult,
} from "../../hooks/useCommandPalette";
import type { ThemeMode } from "../../types/garden";

export interface CommandPaletteModalProps {
  readonly open: boolean;
  readonly query: string;
  readonly results: readonly CommandPaletteResult[];
  readonly activeIndex: number;
  readonly onQueryChange: (query: string) => void;
  readonly onActiveIndexChange: (index: number) => void;
  readonly onClose: () => void;
  readonly onKeyDown: (
    event: React.KeyboardEvent<HTMLInputElement>,
    selected: CommandPaletteResult | undefined,
    setTheme: (mode: ThemeMode) => void,
  ) => void;
  readonly onExecute: (
    item: CommandPaletteResult | undefined,
    setTheme: (mode: ThemeMode) => void,
  ) => void;
  readonly onSetTheme: (mode: ThemeMode) => void;
}

const GROUP_ORDER: readonly CommandCategory[] = [
  "文章",
  "页面",
  "工具",
  "书签",
  "标签",
  "快捷操作",
];

const CATEGORY_ICONS: Record<CommandCategory, typeof FileText> = {
  文章: FileText,
  页面: File,
  工具: Wrench,
  书签: Bookmark,
  标签: Hash,
  快捷操作: Sparkles,
};

export function CommandPaletteModal({
  open,
  query,
  results,
  activeIndex,
  onQueryChange,
  onActiveIndexChange,
  onClose,
  onKeyDown,
  onExecute,
  onSetTheme,
}: CommandPaletteModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = results[activeIndex];

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="命令面板"
      className="fixed inset-0 z-[80] flex items-start justify-center bg-zinc-950/60 px-3 pt-[12vh] dark:bg-black/75"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-2xl shadow-zinc-950/20 dark:border-white/[0.1] dark:bg-zinc-900">
        <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 dark:border-white/[0.06]">
          <Search size={16} className="shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "ArrowDown" ||
                event.key === "ArrowUp" ||
                event.key === "Enter" ||
                event.key === "Escape"
              ) {
                event.stopPropagation();
              }
              onKeyDown(event, selected, onSetTheme);
            }}
            placeholder="搜索文章、页面、工具、书签或快捷操作"
            className="h-14 min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-600"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭命令面板"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <X size={15} />
          </button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">没有匹配结果</p>
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-600">换一个关键词试试</p>
            </div>
          ) : (
            GROUP_ORDER.map((category) => {
              const items = results
                .map((item, index) => ({ item, index }))
                .filter(({ item }) => item.category === category);
              if (items.length === 0) {
                return null;
              }
              const Icon = CATEGORY_ICONS[category];
              return (
                <section key={category} className="mb-1 last:mb-0">
                  <p className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                    {category}
                  </p>
                  {items.map(({ item, index }) => {
                    const active = index === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => onActiveIndexChange(index)}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          onExecute(item, onSetTheme);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          active
                            ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/25 dark:text-emerald-100"
                            : "text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        }`}
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-black/[0.06] bg-white/70 text-zinc-400 dark:border-white/[0.06] dark:bg-zinc-900/60 dark:text-zinc-500">
                          <Icon size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">{item.title}</span>
                          <span className="block truncate text-[11px] text-zinc-400 dark:text-zinc-600">{item.detail}</span>
                        </span>
                        {active && <ArrowRight size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />}
                      </button>
                    );
                  })}
                </section>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-black/[0.06] px-4 py-2 text-[10px] text-zinc-400 dark:border-white/[0.06] dark:text-zinc-600">
          <span className="flex items-center gap-2">
            <kbd className="rounded border border-black/[0.08] px-1.5 py-0.5 font-mono dark:border-white/[0.08]">↑↓</kbd>
            选择
            <kbd className="rounded border border-black/[0.08] px-1.5 py-0.5 font-mono dark:border-white/[0.08]">↵</kbd>
            打开
          </span>
          <span>按 Esc 关闭</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPaletteModal;
