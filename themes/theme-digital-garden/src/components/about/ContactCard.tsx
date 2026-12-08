import { useState } from "react";
import { ArrowUpRight, Check, Github, Mail } from "lucide-react";
import type { FriendLink } from "../../types/garden";

export interface ContactCardProps {
  readonly email: string;
  readonly githubUrl: string;
  readonly friends: readonly FriendLink[];
  readonly onShowToast: (msg: string) => void;
}

export function ContactCard({ email, githubUrl, friends, onShowToast }: ContactCardProps) {
  const [copied, setCopied] = useState(false);

  const copyEmail = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = email;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    onShowToast("邮箱已复制到剪贴板");
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex h-full flex-col gap-5">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          联系我
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyEmail}
            className="group inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--accent)]/50 hover:text-[var(--accent)] active:scale-95"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            ) : (
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="font-mono">{copied ? "已复制" : email}</span>
          </button>
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--accent)]/50 hover:text-[var(--accent)] active:scale-95"
          >
            <Github className="h-3.5 w-3.5" aria-hidden="true" />
            GitHub
          </a>
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">点击邮箱即可一键复制，友链互换请邮件联系。</p>
      </div>

      <div className="min-h-0 flex-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          朋友们
          <span className="ml-1.5 font-mono tabular-nums">{friends.length}</span>
        </h3>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {friends.map((friend) => (
            <li key={friend.name}>
              <a
                href={friend.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-full flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 transition-colors hover:border-[var(--border-hover)]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {friend.name}
                  </span>
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent)]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                  {friend.bio}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default ContactCard;
