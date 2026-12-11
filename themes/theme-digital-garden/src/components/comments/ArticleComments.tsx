import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  ExternalLink,
  Heart,
  Loader2,
  MessageSquare,
  Reply,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { ArticleItem } from "../../types/garden";

export interface ArticleCommentsProps {
  readonly article: ArticleItem;
  readonly onShowToast: (msg: string) => void;
}

interface HaloCommentSpec {
  readonly creationTime?: string;
  readonly content?: string;
  readonly raw?: string;
  readonly quoteReply?: string;
  readonly owner?: HaloCommentOwner;
}

interface HaloCommentOwner {
  readonly displayName?: string;
  readonly avatar?: string;
  readonly kind?: string;
  readonly website?: string;
  readonly annotations?: Readonly<Record<string, string>>;
}

interface HaloCommentStats {
  readonly upvote?: number;
}

interface HaloMetadata {
  readonly name?: string;
  readonly creationTimestamp?: string;
}

interface HaloReply {
  readonly metadata?: HaloMetadata;
  readonly spec?: HaloCommentSpec;
  readonly owner?: HaloCommentOwner;
  readonly stats?: HaloCommentStats;
}

interface HaloReplyList {
  readonly page?: number;
  readonly size?: number;
  readonly total?: number;
  readonly hasNext?: boolean;
  readonly items?: readonly HaloReply[];
}

interface HaloComment {
  readonly metadata?: HaloMetadata;
  readonly spec?: HaloCommentSpec;
  readonly owner?: HaloCommentOwner;
  readonly stats?: HaloCommentStats;
  readonly replies?: HaloReplyList;
}

interface HaloCommentList {
  readonly page?: number;
  readonly size?: number;
  readonly total?: number;
  readonly hasNext?: boolean;
  readonly items?: readonly HaloComment[];
}

interface HaloCommentResponse {
  readonly metadata?: HaloMetadata;
  readonly spec?: {
    readonly approved?: boolean;
  };
}

interface CommentAuthor {
  readonly displayName: string;
  readonly email: string;
  readonly website: string;
}

interface PendingPreview {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly website: string;
  readonly raw: string;
  readonly content: string;
  readonly createdAt: string;
  readonly parentComment?: string;
  readonly quoteReply?: string;
}

interface ReplyTarget {
  readonly commentName: string;
  readonly commentAuthor: string;
  readonly quoteReply?: string;
  readonly quoteAuthor?: string;
}

interface CommentFormProps {
  readonly author: CommentAuthor;
  readonly content: string;
  readonly honeypot: string;
  readonly disabled: boolean;
  readonly error: string;
  readonly formId: string;
  readonly onAuthorChange: (field: keyof CommentAuthor, value: string) => void;
  readonly onContentChange: (value: string) => void;
  readonly onHoneypotChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly submitLabel: string;
  readonly submitting: boolean;
  readonly subtle?: boolean;
}

const COMMENT_AUTHOR_KEY = "dg:comment-author";
const COMMENT_VOTE_KEY = "dg:comment-votes";
const COMMENT_PAGE_SIZE = 20;
const COMMENT_MAX_LENGTH = 4000;
const COMMENT_BADGE = "作者";

function readStoredAuthor(): CommentAuthor {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(COMMENT_AUTHOR_KEY) ?? "{}") as {
      readonly displayName?: unknown;
      readonly email?: unknown;
      readonly website?: unknown;
    };
    return {
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : "",
      email: typeof parsed.email === "string" ? parsed.email : "",
      website: typeof parsed.website === "string" ? parsed.website : "",
    };
  } catch {
    return { displayName: "", email: "", website: "" };
  }
}

function readVotedItems(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(COMMENT_VOTE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeVotedItems(ids: readonly string[]) {
  try {
    window.localStorage.setItem(COMMENT_VOTE_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Local persistence is best-effort when storage is blocked.
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textToSafeHtml(value: string): string {
  return value
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function sanitizeCommentHtml(value: string): string {
  if (!value.trim()) {
    return "";
  }
  const document = new DOMParser().parseFromString(value, "text/html");
  document
    .querySelectorAll(
      "script,style,iframe,object,embed,form,input,textarea,button,select,option,link,meta,base,svg,math",
    )
    .forEach((node) => node.remove());
  document.querySelectorAll("*").forEach((element) => {
    [...element.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const attrValue = attribute.value.trim().toLowerCase();
      if (
        name.startsWith("on") ||
        name === "srcdoc" ||
        name === "style" ||
        ((name === "href" || name === "src" || name === "xlink:href") &&
          (attrValue.startsWith("javascript:") || attrValue.startsWith("data:text/html")))
      ) {
        element.removeAttribute(attribute.name);
      }
    });
    if (element.tagName === "A") {
      element.setAttribute("rel", "noreferrer noopener");
      element.setAttribute("target", "_blank");
    }
  });
  return document.body.innerHTML;
}

function normalizeWebsite(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    return parsed.hostname ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function validateAuthor(author: CommentAuthor): {
  readonly error: string;
  readonly normalizedWebsite: string;
  readonly displayName: string;
} {
  const displayName = author.displayName.trim();
  const email = author.email.trim();
  const website = normalizeWebsite(author.website);
  if (!displayName && !email) {
    return {
      error: "请至少填写昵称或邮箱",
      normalizedWebsite: "",
      displayName: "",
    };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      error: "邮箱格式不正确",
      normalizedWebsite: "",
      displayName: "",
    };
  }
  if (website === null) {
    return {
      error: "网址格式不正确",
      normalizedWebsite: "",
      displayName: "",
    };
  }
  return {
    error: "",
    normalizedWebsite: website,
    displayName: displayNameFor(author),
  };
}

function displayNameFor(author: CommentAuthor): string {
  const name = author.displayName.trim();
  if (name) {
    return name;
  }
  return author.email.trim().split("@")[0] || "访客";
}

function ownerName(owner: HaloCommentOwner | undefined): string {
  return owner?.displayName?.trim() || "访客";
}

function ownerWebsite(
  owner: HaloCommentOwner | undefined,
  specOwner?: HaloCommentOwner,
): string {
  const website =
    owner?.website?.trim() ||
    owner?.annotations?.website?.trim() ||
    specOwner?.annotations?.website?.trim() ||
    "";
  if (!website) {
    return "";
  }
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

function isAdminOwner(owner: HaloCommentOwner | undefined): boolean {
  return owner?.kind !== undefined && owner.kind.toLowerCase() === "user";
}

function formatTimestamp(value: string | undefined): string {
  if (!value) {
    return "";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function initialOf(name: string): string {
  return Array.from(name.replace(/\s+/g, ""))[0]?.toUpperCase() ?? "访";
}

function authorPreview(author: CommentAuthor, raw: string): PendingPreview {
  const safeContent = textToSafeHtml(raw);
  return {
    id: `pending-${Date.now()}-${Math.random()}`,
    displayName: displayNameFor(author),
    email: author.email.trim(),
    website: author.website.trim(),
    raw,
    content: safeContent,
    createdAt: new Date().toISOString(),
  };
}

function pendingStorageKey(postId: string): string {
  return `dg:pending-comments:${postId}`;
}

function readPendingPreviews(postId: string): PendingPreview[] {
  try {
    const raw = window.sessionStorage.getItem(pendingStorageKey(postId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is PendingPreview =>
            typeof item === "object" &&
            item !== null &&
            typeof item.id === "string" &&
            typeof item.raw === "string" &&
            typeof item.content === "string",
        )
      : [];
  } catch {
    return [];
  }
}

function writePendingPreviews(postId: string, previews: readonly PendingPreview[]) {
  try {
    if (previews.length === 0) {
      window.sessionStorage.removeItem(pendingStorageKey(postId));
      return;
    }
    window.sessionStorage.setItem(
      pendingStorageKey(postId),
      JSON.stringify(previews),
    );
  } catch {
    // Session-only feedback is optional.
  }
}

function getPendingPreviewContent(item: PendingPreview): string {
  return item.content;
}

async function readProblemMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      readonly detail?: string;
      readonly title?: string;
      readonly message?: string;
    };
    return (
      payload.detail?.trim() ||
      payload.title?.trim() ||
      payload.message?.trim() ||
      ""
    );
  } catch {
    return "";
  }
}

function mapReply(reply: HaloReply): HaloReply | null {
  if (!reply.metadata?.name) {
    return null;
  }
  return reply;
}

function mapComment(comment: HaloComment): HaloComment | null {
  if (!comment.metadata?.name) {
    return null;
  }
  return comment;
}

function CommentAvatar({ name, avatar }: { readonly name: string; readonly avatar?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [avatar]);
  if (avatar && !failed) {
    return (
      <img
        src={avatar}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-full border border-black/[0.06] object-cover dark:border-white/[0.06]"
      />
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300">
      {initialOf(name)}
    </span>
  );
}

function CommentBody({ html }: { readonly html: string }) {
  const sanitized = useMemo(() => sanitizeCommentHtml(html), [html]);
  if (!sanitized) {
    return null;
  }
  return (
    <div
      className="comment-prose mt-2 max-w-none text-[13px] leading-6 text-zinc-600 dark:text-zinc-300"
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}

function AuthorBadge() {
  return (
    <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
      {COMMENT_BADGE}
    </span>
  );
}

function CommentForm({
  author,
  content,
  honeypot,
  disabled,
  error,
  formId,
  onAuthorChange,
  onContentChange,
  onHoneypotChange,
  onSubmit,
  submitLabel,
  submitting,
  subtle = false,
}: CommentFormProps) {
  const fieldClass =
    "w-full rounded-lg border border-black/[0.08] bg-white px-3 py-2 text-xs text-zinc-800 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/10 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:opacity-60 dark:border-white/[0.08] dark:bg-zinc-950/40 dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:disabled:bg-zinc-900";

  return (
    <form id={formId} onSubmit={onSubmit} noValidate className="space-y-2.5">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[10px] text-zinc-500 dark:text-zinc-500">昵称</span>
          <input
            type="text"
            value={author.displayName}
            onChange={(event) => onAuthorChange("displayName", event.target.value)}
            disabled={disabled || submitting}
            placeholder="怎么称呼你"
            autoComplete="nickname"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] text-zinc-500 dark:text-zinc-500">邮箱</span>
          <input
            type="text"
            inputMode="email"
            value={author.email}
            onChange={(event) => onAuthorChange("email", event.target.value)}
            disabled={disabled || submitting}
            placeholder="选填（与昵称至少填一项，用于接收审核/回复通知）"
            autoComplete="email"
            className={fieldClass}
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-[10px] text-zinc-500 dark:text-zinc-500">网址</span>
        <input
          type="text"
          inputMode="url"
          value={author.website}
          onChange={(event) => onAuthorChange("website", event.target.value)}
          disabled={disabled || submitting}
          placeholder="选填，例如 example.com"
          autoComplete="url"
          className={fieldClass}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[10px] text-zinc-500 dark:text-zinc-500">评论内容</span>
        <textarea
          value={content}
          onChange={(event) => onContentChange(event.target.value)}
          disabled={disabled || submitting}
          rows={subtle ? 3 : 4}
          required
          maxLength={COMMENT_MAX_LENGTH}
          placeholder="留下你的想法…"
          className={`${fieldClass} resize-y leading-6`}
        />
        {/* Honeypot: hidden from people and assistive tech, tempting to bots. */}
        <input
          type="text"
          name="honeypot"
          value={honeypot}
          onChange={(event) => onHoneypotChange(event.target.value)}
          aria-hidden="true"
          tabIndex={-1}
          autoComplete="off"
          className="sr-only"
        />
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[10px] leading-4 text-zinc-400 dark:text-zinc-600">
            无需登录，填写昵称或邮箱即可发表；评论经博主审核后展示
          </p>
          {content.length >= COMMENT_MAX_LENGTH - 200 && (
            <span
              className={`font-mono text-[10px] tabular-nums ${
                content.length >= COMMENT_MAX_LENGTH
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-zinc-400 dark:text-zinc-600"
              }`}
            >
              {content.length} / {COMMENT_MAX_LENGTH}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={disabled || submitting}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {submitting ? "提交中" : submitLabel}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </form>
  );
}

export function ArticleComments({ article, onShowToast }: ArticleCommentsProps) {
  const enabled = article.source === "halo" && Boolean(article.id);
  const canComment = enabled && article.allowComment !== false;
  const [author, setAuthor] = useState<CommentAuthor>(readStoredAuthor);
  const [content, setContent] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [comments, setComments] = useState<readonly HaloComment[]>([]);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [pendingNotice, setPendingNotice] = useState("");
  const [pendingPreviews, setPendingPreviews] = useState<PendingPreview[]>([]);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replyHoneypot, setReplyHoneypot] = useState("");
  const [replyError, setReplyError] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<readonly string[]>([]);
  const [loadingRepliesFor, setLoadingRepliesFor] = useState("");
  const [votedItems, setVotedItems] = useState<readonly string[]>(readVotedItems);
  const [voteCounts, setVoteCounts] = useState<Readonly<Record<string, number>>>({});
  const [votingItem, setVotingItem] = useState("");
  const commentsRequestRef = useRef(0);

  useEffect(() => {
    const storedPreviews = enabled ? readPendingPreviews(article.id) : [];
    setPendingPreviews(storedPreviews);
    setComments([]);
    setCommentsTotal(0);
    setCommentsPage(1);
    setCommentsError("");
    setPendingNotice("");
    setReplyTarget(null);
    setReplyContent("");
    setReplyError("");
    setExpandedReplies([]);
  }, [article.id, enabled]);

  const updatePendingPreviews = useCallback(
    (updater: (current: readonly PendingPreview[]) => PendingPreview[]) => {
      setPendingPreviews((current) => {
        const next = updater(current);
        writePendingPreviews(article.id, next);
        return next;
      });
    },
    [article.id],
  );

  const mergeUniqueComments = useCallback(
    (current: readonly HaloComment[], nextItems: readonly HaloComment[]) => {
      const byName = new Map<string, HaloComment>();
      [...current, ...nextItems].forEach((comment) => {
        const mapped = mapComment(comment);
        if (mapped?.metadata?.name) {
          byName.set(mapped.metadata.name, mapped);
        }
      });
      return [...byName.values()];
    },
    [],
  );

  const loadComments = useCallback(
    async (page: number, replace: boolean) => {
      if (!enabled) {
        return;
      }
      const requestId = commentsRequestRef.current + 1;
      commentsRequestRef.current = requestId;
      setCommentsLoading(true);
      setCommentsError("");
      try {
        const query = new URLSearchParams({
          group: "content.halo.run",
          version: "v1alpha1",
          kind: "Post",
          name: article.id,
          withReplies: "true",
          replySize: "20",
          page: String(page),
          size: String(COMMENT_PAGE_SIZE),
          sort: "creationTimestamp,desc",
        });
        const response = await fetch(
          `/apis/api.halo.run/v1alpha1/comments?${query.toString()}`,
          { credentials: "same-origin", headers: { Accept: "application/json" } },
        );
        if (!response.ok) {
          throw new Error(
            (await readProblemMessage(response)) ||
              `评论加载失败（${response.status}）`,
          );
        }
        const payload = (await response.json()) as HaloCommentList;
        if (requestId !== commentsRequestRef.current) {
          return;
        }
        const items = (payload.items ?? []).filter(
          (item): item is HaloComment => mapComment(item) !== null,
        );
        setComments((current) =>
          replace ? items : mergeUniqueComments(current, items),
        );
        setCommentsTotal(payload.total ?? items.length);
        setCommentsPage(page);
      } catch (error) {
        if (requestId === commentsRequestRef.current) {
          setCommentsError(
            error instanceof Error ? error.message : "评论加载失败，请稍后再试",
          );
        }
      } finally {
        if (requestId === commentsRequestRef.current) {
          setCommentsLoading(false);
        }
      }
    },
    [article.id, enabled, mergeUniqueComments],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void loadComments(1, true);
  }, [enabled, loadComments]);

  useEffect(() => {
    if (!enabled || pendingPreviews.length === 0) {
      return;
    }
    const approvedRaw = new Set<string>();
    comments.forEach((comment) => {
      const commentRaw = comment.spec?.raw?.trim();
      if (commentRaw) {
        approvedRaw.add(commentRaw);
      }
      (comment.replies?.items ?? []).forEach((reply) => {
        const replyRaw = reply.spec?.raw?.trim();
        if (replyRaw) {
          approvedRaw.add(replyRaw);
        }
      });
    });
    const remaining = pendingPreviews.filter(
      (preview) => !approvedRaw.has(preview.raw.trim()),
    );
    if (remaining.length !== pendingPreviews.length) {
      updatePendingPreviews(() => remaining);
    }
  }, [comments, enabled, pendingPreviews, updatePendingPreviews]);

  const updateAuthor = useCallback((field: keyof CommentAuthor, value: string) => {
    setAuthor((current) => ({ ...current, [field]: value }));
    setFormError("");
  }, []);

  const persistAuthor = useCallback((value: CommentAuthor) => {
    try {
      window.localStorage.setItem(
        COMMENT_AUTHOR_KEY,
        JSON.stringify({
          displayName: value.displayName.trim(),
          email: value.email.trim(),
          website: value.website.trim(),
        }),
      );
    } catch {
      // The form still works without local persistence.
    }
  }, []);

  const submitComment = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!canComment || submitting) {
        return;
      }
      const raw = content.trim();
      if (!raw) {
        setFormError("请填写评论内容");
        return;
      }
      if (raw.length > COMMENT_MAX_LENGTH) {
        setFormError(`评论内容不能超过 ${COMMENT_MAX_LENGTH} 字`);
        return;
      }
      const validation = validateAuthor(author);
      if (validation.error) {
        setFormError(validation.error);
        return;
      }
      const normalizedAuthor: CommentAuthor = {
        displayName: validation.displayName,
        email: author.email.trim(),
        website: validation.normalizedWebsite,
      };
      const owner: Record<string, string> = {
        displayName: normalizedAuthor.displayName,
      };
      if (normalizedAuthor.email) {
        owner.email = normalizedAuthor.email;
      }
      if (normalizedAuthor.website) {
        owner.website = normalizedAuthor.website;
      }

      setSubmitting(true);
      setFormError("");
      try {
        const response = await fetch("/apis/api.halo.run/v1alpha1/comments", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            subjectRef: {
              group: "content.halo.run",
              version: "v1alpha1",
              kind: "Post",
              name: article.id,
            },
            owner,
            raw,
            content: textToSafeHtml(raw),
            allowNotification: true,
            honeypot,
          }),
        });
        if (!response.ok) {
          throw new Error(
            (await readProblemMessage(response)) ||
              `评论提交失败（${response.status}）`,
          );
        }
        const payload = (await response.json()) as HaloCommentResponse;
        persistAuthor(normalizedAuthor);
        setAuthor(normalizedAuthor);
        setContent("");
        setHoneypot("");

        if (payload.spec?.approved === false) {
          setPendingNotice("评论已提交，审核通过后将在页面展示");
          updatePendingPreviews((current) => [
            {
              ...authorPreview(normalizedAuthor, raw),
              parentComment: undefined,
            },
            ...current,
          ]);
          onShowToast("评论已提交，审核通过后将在页面展示");
        } else if (payload.spec?.approved === true) {
          setPendingNotice("");
          setCommentsPage(1);
          await loadComments(1, true);
          onShowToast("评论已发布");
        } else {
          setPendingNotice("评论已提交");
          onShowToast("评论已提交");
          await loadComments(1, true);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "评论提交失败，请稍后再试";
        setFormError(message);
        onShowToast(message);
      } finally {
        setSubmitting(false);
      }
    },
    [article.id, author, canComment, content, honeypot, loadComments, onShowToast, persistAuthor, submitting, updatePendingPreviews],
  );

  const submitReply = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!canComment || !replyTarget || replySubmitting) {
        return;
      }
      const raw = replyContent.trim();
      if (!raw) {
        setReplyError("请填写回复内容");
        return;
      }
      if (raw.length > COMMENT_MAX_LENGTH) {
        setReplyError(`回复内容不能超过 ${COMMENT_MAX_LENGTH} 字`);
        return;
      }
      const validation = validateAuthor(author);
      if (validation.error) {
        setReplyError(validation.error);
        return;
      }
      const normalizedAuthor: CommentAuthor = {
        displayName: validation.displayName,
        email: author.email.trim(),
        website: validation.normalizedWebsite,
      };

      setReplySubmitting(true);
      setReplyError("");
      try {
        const response = await fetch(
          `/apis/api.halo.run/v1alpha1/comments/${encodeURIComponent(replyTarget.commentName)}/reply`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              raw,
              content: textToSafeHtml(raw),
              allowNotification: true,
              honeypot: replyHoneypot,
              ...(replyTarget.quoteReply
                ? { quoteReply: replyTarget.quoteReply }
                : {}),
              owner: {
                displayName: normalizedAuthor.displayName,
                ...(normalizedAuthor.email ? { email: normalizedAuthor.email } : {}),
                ...(normalizedAuthor.website ? { website: normalizedAuthor.website } : {}),
              },
            }),
          },
        );
        if (!response.ok) {
          throw new Error(
            (await readProblemMessage(response)) ||
              `回复提交失败（${response.status}）`,
          );
        }
        const payload = (await response.json()) as HaloCommentResponse;
        persistAuthor(normalizedAuthor);
        setAuthor(normalizedAuthor);
        setReplyContent("");
        setReplyHoneypot("");

        if (payload.spec?.approved === false) {
          setPendingNotice("回复已提交，审核通过后将在页面展示");
          updatePendingPreviews((current) => [
            {
              ...authorPreview(normalizedAuthor, raw),
              parentComment: replyTarget.commentName,
              quoteReply: replyTarget.quoteReply,
            },
            ...current,
          ]);
          onShowToast("回复已提交，审核通过后将在页面展示");
          setReplyTarget(null);
        } else {
          setPendingNotice("");
          await loadComments(1, true);
          onShowToast(payload.spec?.approved === true ? "回复已发布" : "回复已提交");
          setReplyTarget(null);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "回复提交失败，请稍后再试";
        setReplyError(message);
        onShowToast(message);
      } finally {
        setReplySubmitting(false);
      }
    },
    [author, canComment, loadComments, onShowToast, persistAuthor, replyContent, replyHoneypot, replySubmitting, replyTarget, updatePendingPreviews],
  );

  const vote = useCallback(
    async (group: "comments" | "replies", name: string, currentUpvote: number) => {
      if (votingItem === name) {
        return;
      }
      const wasVoted = votedItems.includes(name);
      const delta = wasVoted ? -1 : 1;
      setVotingItem(name);
      setVotedItems((current) => {
        const next = wasVoted
          ? current.filter((id) => id !== name)
          : [...current, name];
        writeVotedItems(next);
        return next;
      });
      setVoteCounts((current) => ({
        ...current,
        [name]: Math.max(0, currentUpvote + delta),
      }));
      try {
        const response = await fetch("/apis/api.halo.run/v1alpha1/trackers/upvote", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            group: "content.halo.run",
            plural: group,
            name,
            delta,
          }),
        });
        if (!response.ok) {
          throw new Error("vote failed");
        }
      } catch {
        setVotedItems((current) => {
          const next = wasVoted
            ? [...current, name]
            : current.filter((id) => id !== name);
          writeVotedItems(next);
          return next;
        });
        setVoteCounts((current) => ({
          ...current,
          [name]: Math.max(0, currentUpvote),
        }));
      } finally {
        setVotingItem("");
      }
    },
    [votedItems, votingItem],
  );

  const expandReplies = useCallback(
    async (commentName: string) => {
      if (loadingRepliesFor) {
        return;
      }
      setLoadingRepliesFor(commentName);
      try {
        const response = await fetch(
          `/apis/api.halo.run/v1alpha1/comments/${encodeURIComponent(commentName)}/reply?page=1&size=100`,
          { credentials: "same-origin", headers: { Accept: "application/json" } },
        );
        if (!response.ok) {
          throw new Error(
            (await readProblemMessage(response)) ||
              `回复加载失败（${response.status}）`,
          );
        }
        const payload = (await response.json()) as HaloReplyList;
        const replies = (payload.items ?? []).filter(
          (reply): reply is HaloReply => mapReply(reply) !== null,
        );
        setComments((current) =>
          current.map((item) =>
            item.metadata?.name === commentName
              ? {
                  ...item,
                  replies: {
                    ...item.replies,
                    page: payload.page ?? 1,
                    size: payload.size ?? replies.length,
                    total: payload.total ?? replies.length,
                    hasNext: payload.hasNext ?? false,
                    items: replies,
                  },
                }
              : item,
          ),
        );
        setExpandedReplies((current) =>
          current.includes(commentName) ? current : [...current, commentName],
        );
      } catch (error) {
        onShowToast(
          error instanceof Error ? error.message : "回复加载失败，请稍后再试",
        );
      } finally {
        setLoadingRepliesFor("");
      }
    },
    [loadingRepliesFor, onShowToast],
  );

  if (!enabled) {
    return (
      <section className="mt-8 border-t border-black/[0.06] pt-5 dark:border-white/[0.06]">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          <MessageSquare size={15} className="text-emerald-600 dark:text-emerald-400" />
          评论
        </div>
        <p className="mt-2 rounded-lg border border-dashed border-black/[0.08] px-3 py-3 text-xs leading-5 text-zinc-400 dark:border-white/[0.08] dark:text-zinc-600">
          示例文章暂不连接评论服务，评论会在 Halo 文章页面中开放。
        </p>
      </section>
    );
  }

  const remainingCount = Math.max(0, commentsTotal - comments.length);

  return (
    <section
      id="comments"
      aria-labelledby="comments-title"
      className="mt-9 border-t border-black/[0.06] pt-6 dark:border-white/[0.06]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="comments-title" className="flex items-center gap-2 text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
            <MessageSquare size={16} className="text-emerald-600 dark:text-emerald-400" />
            评论
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-[10px] text-zinc-400 dark:text-zinc-600">
            <ShieldCheck size={12} />
            {canComment
              ? "公开讨论，评论经审核后展示"
              : "本文已关闭评论"}
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-600">
          {commentsTotal} 条评论
        </span>
      </div>

      {!canComment && (
        <p className="mt-3 rounded-lg border border-black/[0.06] bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500 dark:border-white/[0.06] dark:bg-zinc-900/40 dark:text-zinc-400">
          本文已关闭评论
        </p>
      )}

      {canComment && (
        <div className="mt-4 rounded-xl border border-black/[0.07] bg-white p-3.5 dark:border-white/[0.07] dark:bg-zinc-950/20 sm:p-4">
          <CommentForm
            author={author}
            content={content}
            honeypot={honeypot}
            disabled={false}
            error={formError}
            formId="comment-form"
            onAuthorChange={updateAuthor}
            onContentChange={(value) => {
              setContent(value);
              setFormError("");
            }}
            onHoneypotChange={setHoneypot}
            onSubmit={(event) => void submitComment(event)}
            submitLabel="发表评论"
            submitting={submitting}
          />
        </div>
      )}

      {pendingNotice && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-50/70 px-3 py-2.5 text-[11px] leading-5 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-950/20 dark:text-emerald-200">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
          <span>{pendingNotice}</span>
        </div>
      )}

      {pendingPreviews.length > 0 && (
        <div className="mt-4 space-y-2">
          {pendingPreviews.map((preview) => (
            <div
              key={preview.id}
              className="rounded-xl border border-dashed border-amber-500/30 bg-amber-50/40 px-3.5 py-3 dark:border-amber-500/20 dark:bg-amber-950/10"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  {preview.displayName}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                  <Clock3 size={10} />
                  待审核 · 仅自己可见
                </span>
              </div>
              <CommentBody html={getPendingPreviewContent(preview)} />
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 space-y-4">
        {commentsLoading && comments.length === 0 ? (
          <div className="space-y-2">
            {[1, 2].map((item) => (
              <div key={item} className="h-20 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
            ))}
          </div>
        ) : commentsError ? (
          <p className="rounded-lg border border-rose-500/20 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:bg-rose-950/20 dark:text-rose-300">
            {commentsError}
          </p>
        ) : comments.length === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-400 dark:text-zinc-600">
            还没有评论，来留下第一条想法吧。
          </p>
        ) : (
          comments.map((comment) => {
            const commentName = comment.metadata?.name ?? "";
            const name = ownerName(comment.owner);
            const upvote = voteCounts[commentName] ?? comment.stats?.upvote ?? 0;
            const replies = (comment.replies?.items ?? []).filter(
              (reply): reply is HaloReply => mapReply(reply) !== null,
            );
            const replyTotal = comment.replies?.total ?? replies.length;
            const repliesExpanded = expandedReplies.includes(commentName);
            const hasHiddenReplies = replyTotal > replies.length;
            const activeReply =
              replyTarget?.commentName === commentName ? replyTarget : null;
            return (
              <article
                key={commentName}
                className="rounded-xl border border-black/[0.06] px-3.5 py-3 dark:border-white/[0.06]"
              >
                <div className="flex gap-2.5">
                  <CommentAvatar name={name} avatar={comment.owner?.avatar} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">
                        {name}
                      </span>
                      {isAdminOwner(comment.owner) && <AuthorBadge />}
                      <time className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
                        {formatTimestamp(
                          comment.spec?.creationTime ??
                            comment.metadata?.creationTimestamp,
                        )}
                      </time>
                      {ownerWebsite(comment.owner, comment.spec?.owner) && (
                        <a
                          href={ownerWebsite(comment.owner, comment.spec?.owner)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${name} 的网站`}
                          className="text-zinc-300 transition hover:text-emerald-600 dark:text-zinc-700 dark:hover:text-emerald-400"
                        >
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                    <CommentBody html={comment.spec?.content ?? escapeHtml(comment.spec?.raw ?? "")} />
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void vote("comments", commentName, upvote)}
                        disabled={votingItem === commentName}
                        aria-pressed={votedItems.includes(commentName)}
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] tabular-nums transition disabled:cursor-default ${
                          votedItems.includes(commentName)
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-600 dark:hover:bg-zinc-900 dark:hover:text-zinc-300"
                        }`}
                      >
                        <Heart size={11} fill={votedItems.includes(commentName) ? "currentColor" : "none"} />
                        {upvote}
                      </button>
                      {canComment && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              commentName,
                              commentAuthor: name,
                            });
                            setReplyContent("");
                            setReplyError("");
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-600 dark:hover:bg-zinc-900 dark:hover:text-zinc-300"
                        >
                          <Reply size={11} />
                          回复
                        </button>
                      )}
                    </div>

                    {(replies.length > 0 || hasHiddenReplies) && (
                      <div className="mt-2 space-y-2.5 border-l border-black/[0.06] pl-3 dark:border-white/[0.06]">
                        {replies.map((reply) => {
                          const replyName = reply.metadata?.name ?? "";
                          const replyAuthor = ownerName(reply.owner);
                          const replyUpvote =
                            voteCounts[replyName] ?? reply.stats?.upvote ?? 0;
                          return (
                            <div key={replyName} className="flex gap-2">
                              <CommentAvatar
                                name={replyAuthor}
                                avatar={reply.owner?.avatar}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                                    {replyAuthor}
                                  </span>
                                  {isAdminOwner(reply.owner) && <AuthorBadge />}
                                  {reply.spec?.quoteReply && (
                                    <span className="text-[10px] text-zinc-400 dark:text-zinc-600">
                                      回复了某条评论
                                    </span>
                                  )}
                                  <time className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
                                    {formatTimestamp(
                                      reply.spec?.creationTime ??
                                        reply.metadata?.creationTimestamp,
                                    )}
                                  </time>
                                </div>
                                <CommentBody
                                  html={
                                    reply.spec?.content ??
                                    escapeHtml(reply.spec?.raw ?? "")
                                  }
                                />
                                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void vote("replies", replyName, replyUpvote)
                                    }
                                    disabled={
                                      votingItem === replyName
                                    }
                                    aria-pressed={votedItems.includes(replyName)}
                                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] tabular-nums transition disabled:cursor-default ${
                                      votedItems.includes(replyName)
                                        ? "text-emerald-700 dark:text-emerald-300"
                                        : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-600 dark:hover:bg-zinc-900 dark:hover:text-zinc-300"
                                    }`}
                                  >
                                    <Heart
                                      size={11}
                                      fill={votedItems.includes(replyName) ? "currentColor" : "none"}
                                    />
                                    {replyUpvote}
                                  </button>
                                  {canComment && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplyTarget({
                                          commentName,
                                          commentAuthor: replyAuthor,
                                          quoteReply: replyName,
                                          quoteAuthor: replyAuthor,
                                        });
                                        setReplyContent("");
                                        setReplyError("");
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-600 dark:hover:bg-zinc-900 dark:hover:text-zinc-300"
                                    >
                                      <Reply size={11} />
                                      回复
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {hasHiddenReplies && !repliesExpanded && (
                          <button
                            type="button"
                            onClick={() => void expandReplies(commentName)}
                            disabled={loadingRepliesFor === commentName}
                            className="inline-flex items-center gap-1 text-[10px] text-emerald-700 transition hover:text-emerald-800 disabled:opacity-60 dark:text-emerald-300 dark:hover:text-emerald-200"
                          >
                            {loadingRepliesFor === commentName ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <ChevronDown size={11} />
                            )}
                            查看更多回复 ({replyTotal - replies.length})
                          </button>
                        )}
                      </div>
                    )}

                    {activeReply && (
                      <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-50/40 p-3 dark:border-emerald-500/20 dark:bg-emerald-950/10">
                        <div className="mb-2 flex items-center justify-between gap-2 text-[10px] text-zinc-500 dark:text-zinc-500">
                          <span>
                            回复 @{activeReply.quoteAuthor ?? activeReply.commentAuthor}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(null);
                              setReplyError("");
                            }}
                            className="text-zinc-400 transition hover:text-zinc-700 dark:text-zinc-600 dark:hover:text-zinc-300"
                          >
                            取消
                          </button>
                        </div>
                        <CommentForm
                          author={author}
                          content={replyContent}
                          honeypot={replyHoneypot}
                          disabled={false}
                          error={replyError}
                          formId={`reply-form-${commentName}`}
                          onAuthorChange={updateAuthor}
                          onContentChange={(value) => {
                            setReplyContent(value);
                            setReplyError("");
                          }}
                          onHoneypotChange={setReplyHoneypot}
                          onSubmit={(event) => void submitReply(event)}
                          submitLabel="发送回复"
                          submitting={replySubmitting}
                          subtle
                        />
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {remainingCount > 0 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void loadComments(commentsPage + 1, false)}
            disabled={commentsLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] px-3 py-2 text-[11px] text-zinc-600 transition hover:border-black/20 hover:text-zinc-900 disabled:cursor-wait disabled:opacity-60 dark:border-white/[0.08] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
          >
            {commentsLoading ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <ChevronDown size={12} />
            )}
            加载更多评论
          </button>
        </div>
      )}
    </section>
  );
}

export default ArticleComments;
