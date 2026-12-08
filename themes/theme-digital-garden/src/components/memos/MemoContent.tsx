import { Fragment } from "react";

export interface MemoContentProps {
  readonly content: string;
  readonly onTagClick?: (tag: string) => void;
}

const TAG_PATTERN = /#[\p{L}\p{N}_-]+/gu;
const INLINE_CODE_PATTERN = /(`[^`\n]+`)/g;

/** Render inline code spans and clickable `#tags` inside a single text line. */
function renderInline(text: string, onTagClick?: (tag: string) => void): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  const pattern = new RegExp(`${INLINE_CODE_PATTERN.source}|(${TAG_PATTERN.source})`, "gu");
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    if (match[1]) {
      nodes.push(
        <code
          key={`code-${start}`}
          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--text-primary)]"
        >
          {match[1].slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      const tag = match[2].slice(1);
      nodes.push(
        <button
          key={`tag-${start}`}
          type="button"
          onClick={() => onTagClick?.(tag)}
          className="rounded-md px-0.5 font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10 hover:underline hover:underline-offset-2"
        >
          {`#${tag}`}
        </button>,
      );
    }
    cursor = start + match[0].length;
  }
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

/**
 * Minimal, safe memo renderer: paragraphs, `> ` blockquotes and inline code.
 * No raw HTML is ever injected — everything is plain text nodes.
 */
export function MemoContent({ content, onTagClick }: MemoContentProps) {
  const blocks = content.split(/\n{2,}/);
  return (
    <div className="text-[15px] leading-7 text-[var(--text-primary)]">
      {blocks.map((block, index) => {
        const quoteLines = block.split("\n").filter((line) => line.startsWith("> "));
        if (quoteLines.length === block.split("\n").length && quoteLines.length > 0) {
          return (
            <blockquote
              key={index}
              className="border-l-2 border-[var(--accent)] pl-3 text-sm leading-6 text-[var(--text-secondary)]"
            >
              {quoteLines.map((line, i) => (
                <Fragment key={i}>
                  {i > 0 && <br />}
                  {renderInline(line.replace(/^> /, ""), onTagClick)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        return (
          <p key={index} className={index > 0 ? "mt-3" : ""}>
            {block.split("\n").map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {renderInline(line, onTagClick)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export default MemoContent;
