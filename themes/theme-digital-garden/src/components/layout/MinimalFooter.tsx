import { ArrowUp, Github, Mail, Rss } from "lucide-react";
import type { SinglePageItem } from "../../types/garden";

export interface MinimalFooterProps {
  readonly siteStartDate: string;
  readonly githubUrl: string;
  readonly email: string;
  readonly singlePages?: readonly SinglePageItem[];
  readonly onRss: () => void;
}

function uptimeDays(siteStartDate: string): number {
  const start = new Date(`${siteStartDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    return 0;
  }
  const today = new Date();
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.floor((currentDay - startDay) / 86_400_000));
}

export function MinimalFooter({
  siteStartDate,
  githubUrl,
  email,
  singlePages = [],
  onRss,
}: MinimalFooterProps) {
  return (
    <footer className="mx-auto mt-20 w-full max-w-6xl border-t border-black/[0.06] px-4 pb-28 pt-8 dark:border-white/[0.06] md:pb-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <p className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-600">
            已运行 <span className="text-zinc-600 dark:text-zinc-300">{uptimeDays(siteStartDate)}</span> 天
          </p>
          <div className="flex flex-wrap gap-1.5">
            {["Halo 2", "React 19", "Vite", "Tailwind CSS"].map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-black/[0.07] px-2 py-0.5 font-mono text-[10px] text-zinc-400 dark:border-white/[0.07] dark:text-zinc-600"
              >
                {badge}
              </span>
            ))}
          </div>
          {singlePages.length > 0 && (
            <nav aria-label="页面链接" className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-400 dark:text-zinc-600">
              {singlePages.slice(0, 8).map((page) => (
                <a
                  key={page.id}
                  href={`#/pages/${encodeURIComponent(page.slug)}`}
                  className="transition hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  {page.title}
                </a>
              ))}
            </nav>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <a
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <Github size={17} />
          </a>
          <a
            href={`mailto:${email}`}
            aria-label="发送邮件"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <Mail size={17} />
          </a>
          <button
            type="button"
            onClick={onRss}
            aria-label="RSS 订阅"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <Rss size={17} />
          </button>
          <span className="mx-1 h-4 w-px bg-black/[0.08] dark:bg-white/[0.08]" />
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="回到顶部"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <ArrowUp size={17} />
          </button>
        </div>
      </div>
    </footer>
  );
}

export default MinimalFooter;
