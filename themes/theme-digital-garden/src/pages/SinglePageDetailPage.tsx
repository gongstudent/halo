import { useEffect, useState } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import {
  ContentReadingPage,
  resolveShareUrl,
} from "../components/common/ContentReadingPage";
import type { SinglePageItem } from "../types/garden";

export interface SinglePageDetailPageProps {
  readonly singlePages: readonly SinglePageItem[];
  readonly slug: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
}

interface SinglePageDetailResponse {
  readonly content?: {
    readonly raw?: string;
    readonly content?: string;
    readonly html?: string;
  };
}

export function SinglePageDetailPage({
  singlePages,
  slug,
  onShowToast,
  onImageClick,
}: SinglePageDetailPageProps) {
  const [hydratedPage, setHydratedPage] = useState<SinglePageItem | null>(null);
  const basePage = singlePages.find((page) => page.slug === slug);
  const page = hydratedPage?.slug === slug ? hydratedPage : basePage;

  useEffect(() => {
    if (
      !basePage ||
      basePage.contentHtml?.trim() ||
      basePage.contentMarkdown?.trim() ||
      !basePage.id
    ) {
      setHydratedPage(null);
      return;
    }

    const controller = new AbortController();
    fetch(
      `/apis/api.content.halo.run/v1alpha1/singlepages/${encodeURIComponent(basePage.id)}`,
      { signal: controller.signal, headers: { Accept: "application/json" } },
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Single page detail request failed with ${response.status}`);
        }
        return response.json() as Promise<SinglePageDetailResponse>;
      })
      .then((data) => {
        const contentHtml = data.content?.content ?? data.content?.html ?? "";
        const contentMarkdown = data.content?.raw ?? "";
        if (contentHtml || contentMarkdown) {
          setHydratedPage({ ...basePage, contentHtml, contentMarkdown });
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHydratedPage(null);
        }
      });
    return () => controller.abort();
  }, [basePage]);

  if (!page) {
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-xl flex-col items-center justify-center px-4 text-center">
        <p className="font-mono text-sm tabular-nums text-zinc-400">404</p>
        <h1 className="mt-3 text-xl font-semibold text-zinc-900 dark:text-zinc-100">没有找到这个页面</h1>
        <a
          href="#/"
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-black/[0.08] px-3 py-2 text-xs text-zinc-600 dark:border-white/[0.08] dark:text-zinc-400"
        >
          <ArrowLeft size={14} /> 返回首页
        </a>
      </div>
    );
  }

  return (
    <ContentReadingPage
      title={page.title}
      summary={page.summary}
      publishedAt={page.publishedAt}
      publishedTime={page.publishedTime}
      readMinutes={page.readMinutes}
      contentMarkdown={page.contentMarkdown}
      contentHtml={page.contentHtml}
      backHref="#/"
      backLabel="首页"
      emptyMarkdown={`## ${page.title}\n\n这个页面暂时还没有内容。`}
      onShowToast={onShowToast}
      onImageClick={onImageClick}
      routeKey={slug}
      copySuccessMessage="页面链接已复制"
      shareUrl={resolveShareUrl(page.permalink)}
      header={(
        <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] px-2.5 py-1 text-[10px] text-zinc-500 dark:border-white/[0.07] dark:text-zinc-400">
          <FileText size={11} /> 页面
        </span>
      )}
    />
  );
}

export default SinglePageDetailPage;
