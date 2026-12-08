import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, Copy, Info, Lightbulb, TriangleAlert } from "lucide-react";

export interface MarkdownRendererProps {
  readonly markdown?: string;
  readonly html?: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
  readonly onHeadingsParsed?: (
    headings: readonly { id: string; text: string; level: number }[],
  ) => void;
}

interface MarkdownHeading {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

function slugifyHeading(text: string): string {
  const slug = text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
  return slug || "section";
}

function uniqueHeadingId(base: string, used: Set<string>): string {
  let id = base;
  let suffix = 2;
  while (used.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  used.add(id);
  return id;
}

function sanitizeHaloHtml(html: string): string {
  const parser = new DOMParser();
  const document = parser.parseFromString(html, "text/html");
  document
    .querySelectorAll("script,style,iframe,object,embed,form,input,button")
    .forEach((node) => node.remove());
  document.querySelectorAll("*").forEach((element) => {
    [...element.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (
        name.startsWith("on") ||
        name === "srcdoc" ||
        ((name === "href" || name === "src" || name === "xlink:href") &&
          value.startsWith("javascript:"))
      ) {
        element.removeAttribute(attribute.name);
      }
    });
  });
  return document.body.innerHTML;
}

function renderInline(
  text: string,
  onImageClick: (src: string) => void,
  keyPrefix: string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenPattern =
    /(!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={`${keyPrefix}-text-${tokenIndex}`}>{text.slice(lastIndex, match.index)}</Fragment>);
      tokenIndex += 1;
    }

    if (match[0].startsWith("![")) {
      const src = match[3];
      nodes.push(
        <button
          key={`${keyPrefix}-image-${tokenIndex}`}
          type="button"
          onClick={() => onImageClick(src)}
          className="my-1 block max-w-full cursor-zoom-in rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <img src={src} alt={match[2] || "文章图片"} className="max-w-full rounded-xl" loading="lazy" />
        </button>,
      );
    } else if (match[0].startsWith("[")) {
      const href = match[5];
      const safeHref = /^(https?:|\/|#|mailto:)/i.test(href) ? href : "#";
      nodes.push(
        <a key={`${keyPrefix}-link-${tokenIndex}`} href={safeHref} target={safeHref.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
          {match[4]}
        </a>,
      );
    } else if (match[0].startsWith("**")) {
      nodes.push(<strong key={`${keyPrefix}-strong-${tokenIndex}`} className="font-semibold text-zinc-900 dark:text-zinc-100">{match[6]}</strong>);
    } else {
      nodes.push(<code key={`${keyPrefix}-code-${tokenIndex}`}>{match[7]}</code>);
    }
    tokenIndex += 1;
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={`${keyPrefix}-tail`}>{text.slice(lastIndex)}</Fragment>);
  }
  return nodes;
}

interface CodeBlockProps {
  readonly code: string;
  readonly language: string;
  readonly onShowToast: (msg: string) => void;
}

function CodeBlock({ code, language, onShowToast }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n");

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onShowToast("代码已复制到剪贴板");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast("复制失败，请手动选择代码");
    }
  }

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-black/[0.08] bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-900/80">
      <div className="flex items-center justify-between border-b border-black/[0.06] px-3 py-2 dark:border-white/[0.06]">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
          {language || "plain text"}
        </span>
        <button
          type="button"
          onClick={() => void copyCode()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <div className="overflow-x-auto">
        <pre className="min-w-full px-0 py-3 font-mono text-[13px] leading-6">
          <code>
            {lines.map((line, index) => (
              <span key={index} className="flex min-h-6">
                <span className="w-10 shrink-0 select-none pr-3 text-right font-mono tabular-nums text-zinc-300 dark:text-zinc-700">
                  {index + 1}
                </span>
                <span className="whitespace-pre pr-4 text-zinc-700 dark:text-zinc-300">{line || " "}</span>
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

interface ParsedMarkdownBlock {
  readonly type: "heading" | "paragraph" | "code" | "callout" | "list";
  readonly level?: number;
  readonly text?: string;
  readonly language?: string;
  readonly code?: string;
  readonly calloutType?: "NOTE" | "TIP" | "WARNING";
  readonly items?: readonly string[];
  readonly ordered?: boolean;
}

function parseMarkdown(markdown: string): ParsedMarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ParsedMarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^```(\w+)?\s*$/);
    if (fence) {
      const language = fence[1] ?? "";
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ type: "code", language, code: code.join("\n") });
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
      index += 1;
      continue;
    }

    if (/^>\s*\[!(NOTE|TIP|WARNING)\]/i.test(line)) {
      const calloutMatch = line.match(/^>\s*\[!(NOTE|TIP|WARNING)\]\s*(.*)$/i);
      const calloutType = (calloutMatch?.[1]?.toUpperCase() ?? "NOTE") as "NOTE" | "TIP" | "WARNING";
      const calloutLines = calloutMatch?.[2] ? [calloutMatch[2]] : [];
      index += 1;
      while (index < lines.length && /^>/.test(lines[index])) {
        calloutLines.push(lines[index].replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "callout", calloutType, text: calloutLines.join("\n").trim() });
      continue;
    }

    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const items: string[] = [];
      while (
        index < lines.length &&
        (ordered ? /^\d+\.\s+/.test(lines[index]) : /^[-*]\s+/.test(lines[index]))
      ) {
        items.push(lines[index].replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push({ type: "list", items, ordered });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(```|#{1,4}\s|>|[-*]\s+|\d+\.\s+)/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") });
  }
  return blocks;
}

const CALLOUT_STYLES = {
  NOTE: {
    label: "提示",
    icon: Info,
    className: "border-emerald-500/30 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/25 dark:text-emerald-100",
  },
  TIP: {
    label: "建议",
    icon: Lightbulb,
    className: "border-sky-500/25 bg-sky-50/70 text-sky-900 dark:bg-sky-950/20 dark:text-sky-100",
  },
  WARNING: {
    label: "注意",
    icon: TriangleAlert,
    className: "border-amber-500/30 bg-amber-50/70 text-amber-900 dark:bg-amber-950/20 dark:text-amber-100",
  },
} as const;

export function MarkdownRenderer({
  markdown,
  html,
  onShowToast,
  onImageClick,
  onHeadingsParsed,
}: MarkdownRendererProps) {
  const htmlContainerRef = useRef<HTMLDivElement>(null);
  const parsedBlocks = useMemo(
    () => (html ? [] : parseMarkdown(markdown ?? "")),
    [html, markdown],
  );
  const sanitizedHtml = useMemo(
    () => (html ? sanitizeHaloHtml(html) : ""),
    [html],
  );
  const headings = useMemo(() => {
    const used = new Set<string>();
    return parsedBlocks
      .filter((block) => block.type === "heading")
      .map((block) => {
        const text = block.text ?? "";
        return {
          id: uniqueHeadingId(slugifyHeading(text), used),
          text,
          level: block.level ?? 2,
        };
      });
  }, [parsedBlocks]);

  useEffect(() => {
    if (!html) {
      onHeadingsParsed?.(headings);
      return;
    }
    const container = htmlContainerRef.current;
    if (!container) {
      return;
    }
    const used = new Set<string>();
    const nextHeadings: MarkdownHeading[] = [];
    container.querySelectorAll("h1,h2,h3,h4").forEach((heading) => {
      const text = heading.textContent?.trim() ?? "";
      const id = uniqueHeadingId(heading.id || slugifyHeading(text), used);
      heading.id = id;
      nextHeadings.push({ id, text, level: Number(heading.tagName.slice(1)) });
    });
    container.querySelectorAll("img").forEach((image) => {
      image.classList.add("cursor-zoom-in");
    });
    onHeadingsParsed?.(nextHeadings);
  }, [headings, html, onHeadingsParsed, onImageClick]);

  if (html) {
    return (
      <div
        ref={htmlContainerRef}
        className="garden-prose max-w-none"
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        onClick={(event) => {
          const target = event.target;
          if (target instanceof HTMLImageElement) {
            onImageClick(target.currentSrc || target.src);
          }
        }}
      />
    );
  }

  let headingCounter = 0;

  return (
    <div className="garden-prose max-w-none">
      {parsedBlocks.map((block, index) => {
        if (block.type === "heading") {
          const heading = headings[headingCounter] ?? {
            id: slugifyHeading(block.text ?? ""),
            text: block.text ?? "",
            level: block.level ?? 2,
          };
          headingCounter += 1;
          const HeadingTag = (`h${Math.min(4, Math.max(2, block.level ?? 2))}`) as
            | "h2"
            | "h3"
            | "h4";
          return (
            <HeadingTag key={`heading-${index}`} id={heading.id}>
              {block.text}
            </HeadingTag>
          );
        }
        if (block.type === "code") {
          return (
            <CodeBlock
              key={`code-${index}`}
              code={block.code ?? ""}
              language={block.language ?? ""}
              onShowToast={onShowToast}
            />
          );
        }
        if (block.type === "callout") {
          const type = block.calloutType ?? "NOTE";
          const style = CALLOUT_STYLES[type];
          const Icon = style.icon;
          return (
            <aside key={`callout-${index}`} className={`my-5 flex gap-3 rounded-xl border px-4 py-3 ${style.className}`}>
              <Icon size={18} className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.08em]">{style.label}</p>
                <div className="mt-1 whitespace-pre-line text-sm leading-6">
                  {renderInline(block.text ?? "", onImageClick, `callout-${index}`)}
                </div>
              </div>
            </aside>
          );
        }
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag key={`list-${index}`}>
              {(block.items ?? []).map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, onImageClick, `list-${index}-${itemIndex}`)}</li>
              ))}
            </ListTag>
          );
        }
        return (
          <p key={`paragraph-${index}`}>
            {renderInline(block.text ?? "", onImageClick, `paragraph-${index}`)}
          </p>
        );
      })}
    </div>
  );
}

export default MarkdownRenderer;
