import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Square,
  Terminal,
  Trash2,
  XCircle,
} from "lucide-react";
import { copyText, downloadText } from "./toolboxUtils";
import {
  LLM_API_TYPES,
  LLM_PRESETS,
  buildCurlCommand,
  buildLlmRequest,
  buildModelsListRequest,
  classifyHttpStatus,
  effectiveAuthMode,
  extractErrorSummary,
  isLocalEndpoint,
  parseLlmResponse,
  probeThroughLlmProxy,
  resolveTargetUrl,
  splitApiKeys,
  statusLabel,
  type BuiltLlmRequest,
  type LlmConnectionMode,
  type LlmApiType,
  type LlmAuthMode,
  type LlmStatusKind,
} from "./llmHealthCheck";

export interface LlmHealthCheckToolProps {
  readonly onNotify: (message: string) => void;
  readonly enableLlmProxy?: boolean;
}

interface KeyRow {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly enabled: boolean;
}

interface RowResult {
  readonly kind: LlmStatusKind;
  readonly httpStatus?: number;
  readonly elapsedMs?: number;
  readonly summary: string;
  readonly detail: string;
  readonly models: readonly string[];
  readonly curl?: string;
}

type Concurrency = 1 | 3 | 5;
type TimeoutSeconds = 5 | 10 | 20 | 30;

const DEFAULT_PROMPT = "只回复 OK";
const CUSTOM_HEADER_PLACEHOLDER = '{\n  "X-Trace-Id": "toolbox"\n}';

function makeRow(index: number): KeyRow {
  const unique =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${index}-${Math.random()}`;
  return { id: unique, key: "", label: "", enabled: true };
}

function emptyResult(): RowResult {
  return { kind: "idle", summary: "等待开始批量测活", detail: "", models: [] };
}

const STATUS_STYLE: Record<LlmStatusKind, string> = {
  idle: "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]",
  running: "border-sky-300/70 bg-sky-500/10 text-sky-600 dark:border-sky-800 dark:text-sky-400",
  alive:
    "border-emerald-300/70 bg-emerald-500/10 text-emerald-600 dark:border-emerald-900 dark:text-emerald-400",
  invalid: "border-red-300/70 bg-red-500/10 text-red-600 dark:border-red-900 dark:text-red-400",
  quota:
    "border-amber-300/70 bg-amber-500/10 text-amber-600 dark:border-amber-900 dark:text-amber-400",
  forbidden:
    "border-orange-300/70 bg-orange-500/10 text-orange-600 dark:border-orange-900 dark:text-orange-400",
  notfound:
    "border-violet-300/70 bg-violet-500/10 text-violet-600 dark:border-violet-900 dark:text-violet-400",
  timeout:
    "border-rose-300/70 bg-rose-500/10 text-rose-600 dark:border-rose-900 dark:text-rose-400",
  network:
    "border-fuchsia-300/70 bg-fuchsia-500/10 text-fuchsia-600 dark:border-fuchsia-900 dark:text-fuchsia-400",
  error: "border-red-300/70 bg-red-500/10 text-red-600 dark:border-red-900 dark:text-red-400",
};

function StatusIcon({ kind }: { readonly kind: LlmStatusKind }) {
  if (kind === "running") {
    return <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />;
  }
  if (kind === "alive") {
    return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (kind === "idle") {
    return <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  return <XCircle className="h-3.5 w-3.5" aria-hidden="true" />;
}

function StatusBadge({ result }: { readonly result: RowResult }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[result.kind]}`}
    >
      <StatusIcon kind={result.kind} />
      {statusLabel(result.kind)}
    </span>
  );
}

function shortUrl(url: string, max = 94): string {
  if (url.length <= max) {
    return url;
  }
  return `${url.slice(0, max - 1)}…`;
}

function rowDisplayName(row: KeyRow, index: number): string {
  const label = row.label.trim();
  return label ? `#${index + 1} · ${label}` : `#${index + 1}`;
}

interface ProbeOutcome {
  readonly status: number;
  readonly body: string;
  readonly elapsedMs: number;
  readonly viaProxy: boolean;
}

function isCorsOrNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

/**
 * Execute one upstream request either directly from the browser or through the
 * SSRF-safe Halo proxy. Both paths produce the same probe shape.
 */
async function executeProbe(
  request: BuiltLlmRequest,
  mode: Exclude<LlmConnectionMode, "auto">,
  signal: AbortSignal,
): Promise<ProbeOutcome> {
  if (mode === "proxy") {
    const startedAt = performance.now();
    const proxied = await probeThroughLlmProxy(request, signal);
    return {
      status: proxied.status,
      body: proxied.body,
      elapsedMs: proxied.latencyMs || Math.round(performance.now() - startedAt),
      viaProxy: true,
    };
  }
  const startedAt = performance.now();
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal,
  });
  const body = await response.text();
  return {
    status: response.status,
    body,
    elapsedMs: Math.round(performance.now() - startedAt),
    viaProxy: false,
  };
}

export function LlmHealthCheckTool({
  onNotify,
  enableLlmProxy = true,
}: LlmHealthCheckToolProps) {
  const [apiType, setApiType] = useState<LlmApiType>("chat");
  const [urlInput, setUrlInput] = useState("https://api.openai.com");
  const [fullPath, setFullPath] = useState(false);
  const [model, setModel] = useState("gpt-4o-mini");
  const [authMode, setAuthMode] = useState<LlmAuthMode>("auto");
  const [showKeys, setShowKeys] = useState(false);
  const [rows, setRows] = useState<readonly KeyRow[]>(() => [makeRow(0), makeRow(1)]);
  const [results, setResults] = useState<Record<string, RowResult>>({});
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [customHeaders, setCustomHeaders] = useState("");
  const [concurrency, setConcurrency] = useState<Concurrency>(3);
  const [timeoutSeconds, setTimeoutSeconds] = useState<TimeoutSeconds>(10);
  const [connectionMode, setConnectionMode] =
    useState<LlmConnectionMode>("auto");
  const [runningIds, setRunningIds] = useState<readonly string[]>([]);
  const [fetchedModels, setFetchedModels] = useState<readonly string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelsNotice, setModelsNotice] = useState<{
    readonly ok: boolean;
    readonly text: string;
    readonly curl?: string;
  } | null>(null);
  const controllersRef = useRef(new Map<string, AbortController>());
  const modelsAbortRef = useRef<AbortController | null>(null);
  const runGenerationRef = useRef(0);

  const typeMeta = LLM_API_TYPES.find((item) => item.id === apiType) ?? LLM_API_TYPES[0];
  const targetUrl = useMemo(
    () => resolveTargetUrl(urlInput, fullPath, apiType, model.trim()),
    [urlInput, fullPath, apiType, model],
  );
  const localTarget = useMemo(() => isLocalEndpoint(targetUrl), [targetUrl]);
  const autoAuth = effectiveAuthMode(apiType, "auto");

  useEffect(
    () => () => {
      runGenerationRef.current += 1;
      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }
      controllersRef.current.clear();
      modelsAbortRef.current?.abort();
    },
    [],
  );

  const updateRow = (id: string, patch: Partial<KeyRow>): void => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addRow = (): void => {
    setRows((prev) => [...prev, makeRow(prev.length)]);
  };

  const removeRow = (id: string): void => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    setRunningIds((prev) => prev.filter((item) => item !== id));
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.id !== id)));
    setResults((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const applyPaste = (): void => {
    const keys = splitApiKeys(pasteText);
    if (keys.length === 0) {
      onNotify("没有识别到可拆分的内容");
      return;
    }
    setRows((prev) => [
      ...prev,
      ...keys.map((key, index) => ({ ...makeRow(prev.length + index), key })),
    ]);
    setPasteText("");
    setPasteOpen(false);
    setShowKeys(true);
    onNotify(`已拆分为 ${keys.length} 个独立 Key 栏位`);
  };

  const handleKeyInput = (id: string, raw: string): void => {
    const keys = splitApiKeys(raw);
    if (keys.length <= 1) {
      updateRow(id, { key: raw });
      return;
    }
    insertMultipleKeys(id, keys);
  };

  const insertMultipleKeys = (id: string, keys: readonly string[]): void => {
    setRows((prev) => {
      const index = prev.findIndex((row) => row.id === id);
      if (index < 0) {
        return prev;
      }
      const replacements = keys.map((key, offset) => ({
        ...makeRow(index + offset),
        key,
        label: offset === 0 ? prev[index].label : "",
      }));
      return [...prev.slice(0, index), ...replacements, ...prev.slice(index + 1)];
    });
    onNotify(`粘贴内容包含 ${keys.length} 个 Key，已自动拆分`);
  };

  const copyKey = async (row: KeyRow): Promise<void> => {
    if (!row.key.trim()) {
      onNotify("这个栏位还没有填写 Key");
      return;
    }
    if (await copyText(row.key)) {
      onNotify("API Key 已复制到剪贴板");
    }
  };

  const copyCurl = async (result: RowResult): Promise<void> => {
    if (!result.curl) {
      return;
    }
    if (await copyText(result.curl)) {
      onNotify("等效 curl 命令已复制");
    }
  };

  const performRequest = async (
    row: KeyRow,
    generation: number,
  ): Promise<{ row: KeyRow; result: RowResult }> => {
    const built = buildLlmRequest({
      apiType,
      urlInput,
      fullPath,
      model,
      content: prompt,
      authMode,
      key: row.key,
      customHeaders,
    });
    if (!built.ok) {
      return {
        row,
        result: { kind: "error", summary: built.error, detail: "", models: [] },
      };
    }
    if (!row.key.trim()) {
      return {
        row,
        result: {
          kind: "error",
          summary: "Key 为空，已跳过请求",
          detail: "",
          models: [],
          curl: buildCurlCommand(built.request, timeoutSeconds),
        },
      };
    }
    const request = built.request;
    const controller = new AbortController();
    controllersRef.current.set(row.id, controller);
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutSeconds * 1000);
    const localTarget = isLocalEndpoint(request.url);
    const preferredMode: Exclude<LlmConnectionMode, "auto"> =
      connectionMode === "proxy" && enableLlmProxy ? "proxy" : "direct";
    // Auto mode must not proxy localhost presets: the server cannot reach the
    // visitor's own machine, so those are always attempted as a browser call.
    const autoProxyEligible = connectionMode === "auto" && enableLlmProxy && !localTarget;
    try {
      let outcome: ProbeOutcome;
      try {
        outcome = await executeProbe(request, preferredMode, controller.signal);
      } catch (error) {
        if (
          autoProxyEligible &&
          isCorsOrNetworkError(error) &&
          !controller.signal.aborted
        ) {
          outcome = await executeProbe(request, "proxy", controller.signal);
        } else {
          throw error;
        }
      }
      const rawText = outcome.body;
      let payload: unknown = null;
      try {
        payload = rawText ? JSON.parse(rawText) : null;
      } catch {
        payload = null;
      }
      let kind = classifyHttpStatus(outcome.status);
      const parsed = payload !== null ? parseLlmResponse(apiType, payload) : { summary: "", models: [] };
      if (
        kind === "alive" &&
        payload !== null &&
        typeof payload === "object" &&
        !Array.isArray(payload) &&
        "error" in payload
      ) {
        kind = "error";
      }
      const summary =
        kind === "alive" ? parsed.summary || "请求成功" : extractErrorSummary(rawText);
      return {
        row,
        result: {
          kind,
          httpStatus: outcome.status,
          elapsedMs: outcome.elapsedMs,
          summary,
          detail:
            rawText.slice(0, 1200) +
            (outcome.viaProxy ? "\n\n（经由服务端代理）" : ""),
          models: parsed.models,
          curl: buildCurlCommand(request, timeoutSeconds),
        },
      };
    } catch (error) {
      const isAbort = controller.signal.aborted;
      const kind: LlmStatusKind = timedOut ? "timeout" : isAbort ? "error" : "network";
      const message = isAbort
        ? timedOut
          ? `请求超过 ${timeoutSeconds}s，已中止`
          : "测活已停止"
        : error instanceof TypeError
          ? "浏览器报告 TypeError：可能是 CORS 未放行、HTTPS 页面请求 HTTP 服务、网络不通或代理拦截。"
          : error instanceof Error
            ? error.message
            : String(error);
      return {
        row,
        result: {
          kind,
          summary: message,
          detail: error instanceof Error ? error.stack ?? error.message : String(error),
          models: [],
          curl: buildCurlCommand(request, timeoutSeconds),
        },
      };
    } finally {
      window.clearTimeout(timer);
      controllersRef.current.delete(row.id);
      if (generation === runGenerationRef.current) {
        setRunningIds((prev) => prev.filter((item) => item !== row.id));
      }
    }
  };

  const runRows = async (targets: readonly KeyRow[]): Promise<void> => {
    if (!targets.length) {
      onNotify("没有启用的 Key 可测试");
      return;
    }
    const buildProbe = buildLlmRequest({
      apiType,
      urlInput,
      fullPath,
      model,
      content: prompt,
      authMode,
      key: targets[0].key,
      customHeaders,
    });
    if (!buildProbe.ok) {
      onNotify(buildProbe.error);
      return;
    }
    runGenerationRef.current += 1;
    const generation = runGenerationRef.current;
    setRunningIds(targets.map((row) => row.id));
    setResults((prev) => {
      const next = { ...prev };
      for (const row of targets) {
        next[row.id] = {
          kind: "running",
          summary: `正在请求 ${shortUrl(resolveTargetUrl(urlInput, fullPath, apiType, model), 70)}`,
          detail: "",
          models: [],
        };
      }
      return next;
    });
    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (generation === runGenerationRef.current) {
        const next = targets[cursor];
        cursor += 1;
        if (!next) {
          return;
        }
        const outcome = await performRequest(next, generation);
        if (generation !== runGenerationRef.current) {
          return;
        }
        setResults((prev) => ({ ...prev, [outcome.row.id]: outcome.result }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
    if (generation === runGenerationRef.current) {
      onNotify("批量测活完成");
    }
  };

  const runBatch = (): void => {
    const enabled = rows.filter((row) => row.enabled && row.key.trim());
    if (enabled.length === 0) {
      onNotify("请至少填写一个启用的 Key");
      return;
    }
    void runRows(enabled);
  };

  const retest = (row: KeyRow): void => {
    void runRows([row]);
  };

  const stopAll = (): void => {
    runGenerationRef.current += 1;
    for (const controller of controllersRef.current.values()) {
      controller.abort();
    }
    controllersRef.current.clear();
    setRunningIds([]);
    setResults((prev) => {
      const next: Record<string, RowResult> = { ...prev };
      for (const [id, result] of Object.entries(prev)) {
        if (result.kind === "running") {
          next[id] = { kind: "error", summary: "测活已停止", detail: "", models: [] };
        }
      }
      return next;
    });
    onNotify("已停止全部测活请求");
  };

  const fetchModelsWithFirstKey = async (): Promise<void> => {
    if (fetchingModels) {
      return;
    }
    const first = rows.find((row) => row.enabled && row.key.trim());
    if (!first) {
      const msg = "请先在下方 Key 栏中填写并启用至少一个 Key";
      setModelsNotice({ ok: false, text: msg });
      onNotify(msg);
      return;
    }
    const built = buildModelsListRequest({
      apiType,
      urlInput,
      fullPath,
      authMode,
      key: first.key,
      customHeaders,
    });
    if (!built.ok) {
      setModelsNotice({ ok: false, text: built.error });
      onNotify(built.error);
      return;
    }
    const curl = buildCurlCommand(built.request, timeoutSeconds);
    modelsAbortRef.current?.abort();
    const controller = new AbortController();
    modelsAbortRef.current = controller;
    const timeoutHandle = window.setTimeout(() => controller.abort(), timeoutSeconds * 1000);
    setFetchingModels(true);
    setModelsNotice(null);
    const localTarget = isLocalEndpoint(built.request.url);
    const preferredMode: Exclude<LlmConnectionMode, "auto"> =
      connectionMode === "proxy" && enableLlmProxy ? "proxy" : "direct";
    const autoProxyEligible = connectionMode === "auto" && enableLlmProxy && !localTarget;
    try {
      let outcome: ProbeOutcome;
      try {
        outcome = await executeProbe(built.request, preferredMode, controller.signal);
      } catch (error) {
        if (
          autoProxyEligible &&
          isCorsOrNetworkError(error) &&
          !controller.signal.aborted
        ) {
          outcome = await executeProbe(built.request, "proxy", controller.signal);
        } else {
          throw error;
        }
      }
      const rawText = outcome.body;
      let payload: unknown = null;
      if (rawText.trim()) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          payload = null;
        }
      }
      const parsed = parseLlmResponse("models", payload);
      if (outcome.status >= 200 && outcome.status < 300 && parsed.models.length > 0) {
        setFetchedModels(parsed.models);
        if (!model.trim()) {
          setModel(parsed.models[0]);
        }
        const okMsg = `已拉取 ${parsed.models.length} 个模型，点击下方或从列表选择`;
        setModelsNotice({ ok: true, text: okMsg });
        onNotify(`已拉取 ${parsed.models.length} 个模型`);
      } else if (outcome.status >= 200 && outcome.status < 300) {
        const detail = parsed.summary || extractErrorSummary(rawText) || "接口未返回可用模型列表";
        setModelsNotice({ ok: false, text: detail, curl });
        onNotify(detail);
      } else {
        const errMsg = `HTTP ${outcome.status} · ${extractErrorSummary(rawText)}`;
        setModelsNotice({ ok: false, text: errMsg, curl });
        onNotify(`拉取模型失败：HTTP ${outcome.status}`);
      }
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      const errMsg = aborted
        ? `拉取超时（${timeoutSeconds}s）`
        : error instanceof TypeError
          ? "被浏览器 CORS 或网络拦截，可点击右侧复制 curl 到终端获取"
          : "拉取模型列表失败";
      setModelsNotice({ ok: false, text: errMsg, curl });
      onNotify(errMsg);
    } finally {
      window.clearTimeout(timeoutHandle);
      if (modelsAbortRef.current === controller) {
        modelsAbortRef.current = null;
      }
      setFetchingModels(false);
    }
  };

  const copyWorkingKeys = async (): Promise<void> => {
    const working = rows
      .filter((row) => results[row.id]?.kind === "alive" && row.key.trim())
      .map((row) => row.key.trim());
    if (!working.length) {
      onNotify("暂无可用 Key");
      return;
    }
    if (await copyText(working.join("\n"))) {
      onNotify(`已复制 ${working.length} 个可用 Key`);
    }
  };

  const clearFailed = (): void => {
    const failedIds = new Set(
      rows
        .filter((row) => {
          const kind = results[row.id]?.kind;
          return kind !== undefined && kind !== "idle" && kind !== "running" && kind !== "alive";
        })
        .map((row) => row.id),
    );
    if (!failedIds.size) {
      onNotify("没有需要清除的失败栏位");
      return;
    }
    setRows((prev) => {
      const next = prev.filter((row) => !failedIds.has(row.id));
      return next.length ? next : [makeRow(0)];
    });
    setResults((prev) => {
      const next = { ...prev };
      for (const id of failedIds) {
        delete next[id];
      }
      return next;
    });
    onNotify(`已清除 ${failedIds.size} 个失败栏位`);
  };

  const summary = useMemo(() => {
    const base = { alive: 0, invalid: 0, quota: 0, other: 0, idle: 0, running: 0 };
    for (const row of rows) {
      const kind = results[row.id]?.kind ?? "idle";
      if (kind === "alive") base.alive += 1;
      else if (kind === "invalid") base.invalid += 1;
      else if (kind === "quota") base.quota += 1;
      else if (kind === "running") base.running += 1;
      else if (kind === "idle") base.idle += 1;
      else base.other += 1;
    }
    return base;
  }, [rows, results]);

  const exportReport = (format: "markdown" | "json"): void => {
    const generatedAt = new Date().toISOString();
    if (format === "json") {
      const payload = {
        generatedAt,
        endpoint: resolveTargetUrl(urlInput, fullPath, apiType, model),
        apiType,
        model,
        rows: rows.map((row, index) => ({
          index: index + 1,
          label: row.label,
          enabled: row.enabled,
          status: results[row.id]?.kind ?? "idle",
          httpStatus: results[row.id]?.httpStatus,
          elapsedMs: results[row.id]?.elapsedMs,
          summary: results[row.id]?.summary,
        })),
      };
      downloadText(
        `llm-health-${Date.now()}.json`,
        JSON.stringify(payload, null, 2),
        "application/json;charset=utf-8",
      );
    } else {
      const lines = [
        "# AI 大模型接口测活报告",
        "",
        `- 生成时间：${generatedAt}`,
        `- 请求类型：${typeMeta.label}`,
        `- 模型：${model || "（未填写）"}`,
        `- 目标 URL：${resolveTargetUrl(urlInput, fullPath, apiType, model)}`,
        `- 汇总：存活 ${summary.alive} / 401 ${summary.invalid} / 额度限流 ${summary.quota} / 其它失败 ${summary.other}`,
        "",
        "| # | 备注 | Key | 状态 | HTTP | 耗时 | 摘要 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
        ...rows.map((row, index) => {
          const result = results[row.id];
          const masked = row.key ? `${row.key.slice(0, 5)}…${row.key.slice(-4)}` : "（空）";
          const summaryText = (result?.summary ?? "未测试").replaceAll("|", "\\|").replaceAll("\n", " ");
          return `| ${index + 1} | ${row.label || "-"} | \`${masked}\` | ${statusLabel(result?.kind ?? "idle")} | ${result?.httpStatus ?? "-"} | ${result?.elapsedMs ?? "-"} ms | ${summaryText} |`;
        }),
      ];
      downloadText(`llm-health-${Date.now()}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
    }
    onNotify(`测活报告已导出为 ${format.toUpperCase()}`);
  };

  const switchApiType = (next: LlmApiType): void => {
    setApiType(next);
    const meta = LLM_API_TYPES.find((item) => item.id === next);
    if (meta) {
      setModel(meta.defaultModel);
    }
  };

  const selectClass =
    "h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]";
  const inputClass =
    "h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]";

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">请求地址</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Key 只保存在当前页面内存中；跨域时可由服务端安全代理转发。
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
            <Terminal className="h-3 w-3" aria-hidden="true" />
            纯浏览器端
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {LLM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.hint}
              onClick={() => {
                setUrlInput(preset.baseUrl);
              }}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                urlInput === preset.baseUrl
                  ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-2 lg:grid-cols-[1fr_auto] lg:items-center">
          <input
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
            aria-label="Base URL 或完整 Endpoint URL"
            placeholder="https://api.example.com 或 https://api.example.com/v1"
            className={`${inputClass} font-mono text-xs`}
          />
          <label className="flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={fullPath}
              onChange={(event) => setFullPath(event.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent)]"
            />
            使用完整路径（不自动拼接）
          </label>
        </div>
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2">
          <span className="mt-0.5 shrink-0 text-[10px] text-[var(--text-muted)]">实际请求</span>
          <code className="min-w-0 break-all font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">
            {targetUrl || "填写 URL 后这里会实时预览"}
          </code>
        </div>
        <div className="mt-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">连接方式</span>
            {connectionMode === "auto" && localTarget && (
              <span className="text-[10px] text-[var(--text-muted)]">
                localhost 预设仅在浏览器本机可达，自动模式下不会走服务端代理
              </span>
            )}
            {!enableLlmProxy && (
              <span className="text-[10px] text-amber-600 dark:text-amber-400">
                站点未启用服务端代理
              </span>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label="连接方式"
            className="flex flex-wrap gap-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={connectionMode === "auto"}
              onClick={() => setConnectionMode("auto")}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                connectionMode === "auto"
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              自动（跨域时走服务端代理）
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={connectionMode === "proxy"}
              disabled={!enableLlmProxy}
              title={enableLlmProxy ? "经 Halo 后端 SSRF 安全代理请求" : "站点已关闭服务端代理"}
              onClick={() => setConnectionMode("proxy")}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                connectionMode === "proxy"
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              服务端代理
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={connectionMode === "direct"}
              onClick={() => setConnectionMode("direct")}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                connectionMode === "direct"
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              浏览器直连
            </button>
          </div>
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 lg:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">请求 API 类型</span>
          <div role="radiogroup" aria-label="请求 API 类型" className="flex flex-wrap gap-1">
            {LLM_API_TYPES.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={apiType === option.id}
                onClick={() => switchApiType(option.id)}
                title={option.label}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  apiType === option.id
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {option.shortLabel}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">鉴权方式</span>
          <select
            value={authMode}
            onChange={(event) => setAuthMode(event.target.value as LlmAuthMode)}
            aria-label="鉴权方式"
            className={`${selectClass} w-full`}
          >
            <option value="auto">跟随 API 类型（{autoAuth}）</option>
            <option value="bearer">Bearer Token</option>
            <option value="x-api-key">x-api-key</option>
            <option value="x-goog-api-key">x-goog-api-key</option>
            <option value="query">Query ?key=</option>
          </select>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">模型名称</span>
          <div className="flex gap-1.5">
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              aria-label="模型名称"
              className={`${inputClass} font-mono text-xs`}
            />
            <button
              type="button"
              disabled={fetchingModels}
              onClick={() => void fetchModelsWithFirstKey()}
              title="使用首个启用 Key 拉取模型列表"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${fetchingModels ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {fetchingModels ? "拉取中…" : "拉取模型"}
            </button>
          </div>
          {fetchedModels.length > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <select
                value={fetchedModels.includes(model) ? model : ""}
                onChange={(event) => {
                  if (event.target.value) {
                    setModel(event.target.value);
                  }
                }}
                aria-label="已拉取的模型列表"
                className={`${selectClass} h-8 flex-1 font-mono text-[11px]`}
              >
                <option value="">
                  已拉取 {fetchedModels.length} 个模型（点击选择填入）
                </option>
                {fetchedModels.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setFetchedModels([]);
                  setModelsNotice(null);
                }}
                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--border-hairline)] px-2 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                清空
              </button>
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(fetchedModels.length > 0 ? fetchedModels.slice(0, 10) : typeMeta.models).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setModel(name)}
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                  model === name
                    ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          {modelsNotice && (
            <div
              className={`mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                modelsNotice.ok
                  ? "border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300"
                  : "border-amber-300/60 bg-amber-500/10 text-amber-700 dark:border-amber-900 dark:text-amber-300"
              }`}
            >
              <span className="min-w-0 break-all">{modelsNotice.text}</span>
              {modelsNotice.curl && (
                <button
                  type="button"
                  onClick={() => {
                    void copyText(modelsNotice.curl ?? "").then((ok) => {
                      if (ok) {
                        onNotify("拉取模型 curl 命令已复制");
                      }
                    });
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-current/25 px-1.5 py-0.5 text-[10px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Terminal className="h-3 w-3" aria-hidden="true" />
                  复制 curl
                </button>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1">
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">并发数</span>
            <select
              value={concurrency}
              onChange={(event) => setConcurrency(Number(event.target.value) as Concurrency)}
              aria-label="并发数"
              className={`${selectClass} w-full`}
            >
              <option value={1}>1</option>
              <option value={3}>3</option>
              <option value={5}>5</option>
            </select>
          </label>
          <label className="flex-1">
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">超时设置</span>
            <select
              value={timeoutSeconds}
              onChange={(event) => setTimeoutSeconds(Number(event.target.value) as TimeoutSeconds)}
              aria-label="超时设置"
              className={`${selectClass} w-full`}
            >
              <option value={5}>5s</option>
              <option value={10}>10s</option>
              <option value={20}>20s</option>
              <option value={30}>30s</option>
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">API Key 栏位</span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">{rows.length} 栏</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowKeys((value) => !value)}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              {showKeys ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
              {showKeys ? "隐藏明文" : "显示明文"}
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen((value) => !value)}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              批量粘贴拆分
            </button>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              添加 Key 栏
            </button>
          </div>
        </div>

        {pasteOpen && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5">
            <label className="block text-[11px] text-[var(--text-secondary)]">
              每行一个，或使用逗号 / 分号分隔
              <textarea
                value={pasteText}
                onChange={(event) => setPasteText(event.target.value)}
                rows={3}
                spellCheck={false}
                placeholder="sk-aaa...\nsk-bbb...\nsk-ccc..."
                className="mt-1 w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </label>
            <div className="mt-2 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPasteOpen(false);
                  setPasteText("");
                }}
                className="h-7 rounded-lg px-2 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={applyPaste}
                className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
              >
                拆分并添加
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-[var(--border-hairline)]">
          {rows.map((row, index) => {
            const result = results[row.id] ?? emptyResult();
            return (
              <div key={row.id} className="grid gap-2 px-3.5 py-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-start">
                <div className="flex items-center gap-2 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(event) => updateRow(row.id, { enabled: event.target.checked })}
                      aria-label={`启用第 ${index + 1} 个 Key`}
                      className="h-3.5 w-3.5 accent-[var(--accent)]"
                    />
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {rowDisplayName(row, index)}
                    </span>
                  </label>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-col gap-1.5 sm:flex-row">
                    <input
                      value={row.label}
                      onChange={(event) => updateRow(row.id, { label: event.target.value })}
                      aria-label={`第 ${index + 1} 个 Key 的备注标签`}
                      placeholder="备注（可选）"
                      className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] sm:w-32"
                    />
                    <input
                      type={showKeys ? "text" : "password"}
                      value={row.key}
                      onChange={(event) => handleKeyInput(row.id, event.target.value)}
                      onPaste={(event) => {
                        const pasted = splitApiKeys(event.clipboardData.getData("text"));
                        if (pasted.length > 1) {
                          event.preventDefault();
                          insertMultipleKeys(row.id, pasted);
                        }
                      }}
                      aria-label={`第 ${index + 1} 个 API Key`}
                      placeholder="粘贴 API Key，可一次性粘贴多个"
                      autoComplete="off"
                      spellCheck={false}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]"
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <StatusBadge result={result} />
                    {result.httpStatus !== undefined && (
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">HTTP {result.httpStatus}</span>
                    )}
                    {result.elapsedMs !== undefined && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {result.elapsedMs} ms
                      </span>
                    )}
                    {result.summary && result.kind !== "idle" && (
                      <span
                        title={result.summary}
                        className={`min-w-0 flex-1 truncate text-[11px] ${
                          result.kind === "alive" ? "text-[var(--text-secondary)]" : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {result.summary}
                      </span>
                    )}
                    {result.curl && (
                      <button
                        type="button"
                        onClick={() => void copyCurl(result)}
                        className="inline-flex items-center gap-1 text-[10px] text-[var(--accent)] hover:underline"
                      >
                        <Terminal className="h-3 w-3" aria-hidden="true" />
                        复制 curl
                      </button>
                    )}
                  </div>
                  {result.detail && result.kind !== "alive" && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-[10px] text-[var(--text-muted)]">查看详情</summary>
                      <pre className="mt-1 max-h-32 overflow-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)]">
                        {result.detail}
                      </pre>
                    </details>
                  )}
                  {result.models.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {result.models.slice(0, 8).map((item) => (
                        <span
                          key={item}
                          className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-secondary)]"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 lg:pt-1">
                  <button
                    type="button"
                    onClick={() => retest(row)}
                    disabled={runningIds.includes(row.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    aria-label={`重测第 ${index + 1} 个 Key`}
                    title="重测"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyKey(row)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    aria-label={`复制第 ${index + 1} 个 Key`}
                    title="复制 Key"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    disabled={rows.length <= 1}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-red-400"
                    aria-label={`删除第 ${index + 1} 个 Key`}
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
        <button
          type="button"
          onClick={() => setAdvancedOpen((value) => !value)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-xs font-semibold text-[var(--text-primary)]">高级设置</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${advancedOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {advancedOpen && (
          <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-secondary)]">测试提示词</span>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                className="w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-secondary)]">自定义 JSON 请求头</span>
              <textarea
                value={customHeaders}
                onChange={(event) => setCustomHeaders(event.target.value)}
                rows={4}
                spellCheck={false}
                placeholder={CUSTOM_HEADER_PLACEHOLDER}
                className="w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </label>
          </div>
        )}
      </section>

      <div className="-mx-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 sm:sticky sm:bottom-0 sm:z-10 sm:bg-[var(--bg-card)]/95 sm:backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={runBatch}
            disabled={summary.running > 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            开始批量测活
          </button>
          <button
            type="button"
            onClick={stopAll}
            disabled={summary.running === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            停止测活
          </button>
          <span className="mx-1 hidden h-4 w-px bg-[var(--border-hairline)] sm:block" />
          <button
            type="button"
            onClick={() => void copyWorkingKeys()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            仅复制可用 Key
          </button>
          <button
            type="button"
            onClick={clearFailed}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            清除无效/失败栏
          </button>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => exportReport("markdown")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => exportReport("json")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[var(--text-muted)]">
          <span className="text-emerald-600 dark:text-emerald-400">存活 {summary.alive}</span>
          <span className="text-red-600 dark:text-red-400">401 无效 {summary.invalid}</span>
          <span className="text-amber-600 dark:text-amber-400">额度/限流 {summary.quota}</span>
          <span>其它失败 {summary.other}</span>
          <span>待测 {summary.idle}</span>
          <span className="ml-auto font-mono">{rows.filter((row) => row.enabled).length} 启用</span>
        </div>
      </div>
    </div>
  );
}

export default LlmHealthCheckTool;
