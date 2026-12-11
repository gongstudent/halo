export type LlmApiType = "chat" | "response" | "message" | "models" | "gemini" | "embedding";
export type LlmAuthMode = "auto" | "bearer" | "x-api-key" | "x-goog-api-key" | "query";

export interface LlmApiTypeOption {
  readonly id: LlmApiType;
  readonly label: string;
  readonly shortLabel: string;
  readonly defaultModel: string;
  readonly models: readonly string[];
}

export const LLM_API_TYPES: readonly LlmApiTypeOption[] = [
  {
    id: "chat",
    label: "Chat Completions",
    shortLabel: "Chat",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "deepseek-chat"],
  },
  {
    id: "response",
    label: "Responses API",
    shortLabel: "Response",
    defaultModel: "gpt-4.1-mini",
    models: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-4o"],
  },
  {
    id: "message",
    label: "Anthropic Messages",
    shortLabel: "Message",
    defaultModel: "claude-3-5-haiku-latest",
    models: ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest", "claude-3-5-sonnet-latest"],
  },
  {
    id: "models",
    label: "Models 列表",
    shortLabel: "Models",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4.1-mini", "deepseek-chat"],
  },
  {
    id: "gemini",
    label: "Gemini GenerateContent",
    shortLabel: "Gemini",
    defaultModel: "gemini-2.0-flash",
    models: ["gemini-2.0-flash", "gemini-2.5-pro", "gemini-2.0-flash-lite"],
  },
  {
    id: "embedding",
    label: "OpenAI Embeddings",
    shortLabel: "Embedding",
    defaultModel: "text-embedding-3-small",
    models: ["text-embedding-3-small", "text-embedding-3-large"],
  },
];

export interface LlmPreset {
  readonly id: string;
  readonly name: string;
  readonly baseUrl: string;
  readonly hint: string;
}

export const LLM_PRESETS: readonly LlmPreset[] = [
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com",
    hint: "Chat / Responses / Models / Embeddings",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    hint: "Messages API",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    hint: "OpenAI 兼容接口",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api",
    hint: "OpenAI 兼容中转",
  },
  {
    id: "gemini",
    name: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    hint: "GenerateContent",
  },
  {
    id: "ollama",
    name: "Ollama",
    baseUrl: "http://localhost:11434",
    hint: "本机 OpenAI 兼容接口",
  },
];

export type LlmStatusKind =
  | "idle"
  | "running"
  | "alive"
  | "invalid"
  | "quota"
  | "forbidden"
  | "notfound"
  | "timeout"
  | "network"
  | "error";

export interface LlmRequestConfig {
  readonly apiType: LlmApiType;
  readonly urlInput: string;
  readonly fullPath: boolean;
  readonly model: string;
  readonly content: string;
  readonly authMode: LlmAuthMode;
  readonly key: string;
  readonly customHeaders: string;
}

export interface BuiltLlmRequest {
  readonly url: string;
  readonly previewUrl: string;
  readonly secretUrl?: string;
  readonly method: "GET" | "POST";
  readonly headers: Record<string, string>;
  readonly body?: string;
  readonly effectiveAuthMode: Exclude<LlmAuthMode, "auto">;
}

interface BuildSuccess {
  readonly ok: true;
  readonly request: BuiltLlmRequest;
}

interface BuildFailure {
  readonly ok: false;
  readonly error: string;
}

const JSON_HEADER = "application/json";

function splitUrlSafely(input: string): URL | null {
  try {
    return new URL(input);
  } catch {
    return null;
  }
}

function hasScheme(value: string): boolean {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(value);
}

function isLocalHost(value: string): boolean {
  return /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|::1)(?::\d+)?(?:[/?#]|$)/i.test(
    value,
  );
}

/** Add a sensible protocol and remove trailing slashes without touching query strings. */
export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }
  const withScheme = hasScheme(trimmed)
    ? trimmed
    : `${isLocalHost(trimmed) ? "http" : "https"}://${trimmed}`;
  const parsed = splitUrlSafely(withScheme);
  if (!parsed) {
    return withScheme.replace(/\/+$/, "");
  }
  if (parsed.pathname !== "/") {
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  }
  return parsed.toString().replace(/\/$/, "");
}

function segments(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

/**
 * Join a base URL and endpoint path while removing the longest common
 * boundary. This is what prevents `/v1/v1/chat/completions` when a user
 * supplies either `https://host` or `https://host/v1`.
 */
export function joinUrlSmart(base: string, endpointPath: string): string {
  const normalized = normalizeUrlInput(base);
  const parsed = splitUrlSafely(normalized);
  if (!parsed) {
    return `${normalized.replace(/\/+$/, "")}/${endpointPath.replace(/^\/+/, "")}`;
  }
  const baseParts = segments(parsed.pathname);
  const targetParts = segments(endpointPath);
  let overlap = 0;
  const max = Math.min(baseParts.length, targetParts.length);
  for (let size = max; size > 0; size -= 1) {
    const baseTail = baseParts.slice(baseParts.length - size).join("/");
    const targetHead = targetParts.slice(0, size).join("/");
    if (baseTail === targetHead) {
      overlap = size;
      break;
    }
  }
  parsed.pathname = `/${[...baseParts, ...targetParts.slice(overlap)].join("/")}`;
  return parsed.toString().replace(/\/$/, "");
}

export function endpointPath(apiType: LlmApiType, model: string): string {
  switch (apiType) {
    case "chat":
      return "/v1/chat/completions";
    case "response":
      return "/v1/responses";
    case "message":
      return "/v1/messages";
    case "models":
      return "/v1/models";
    case "embedding":
      return "/v1/embeddings";
    case "gemini":
      return `/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  }
}

function stripKnownEndpointSuffix(url: string): string {
  const parsed = splitUrlSafely(url);
  if (!parsed) {
    return url;
  }
  const stripped = parsed.pathname.replace(
    /(?:\/v1\/(?:chat\/completions|responses|messages|embeddings|models)|\/(?:chat\/completions|responses|messages|embeddings|models)|\/v1beta\/models(?:\/[^/]+:generateContent)?|\/api\/tags)\/?$/i,
    "",
  );
  parsed.pathname = stripped || "/";
  return parsed.toString().replace(/\/$/, "");
}

export function resolveTargetUrl(
  urlInput: string,
  fullPath: boolean,
  apiType: LlmApiType,
  model: string,
): string {
  const normalized = normalizeUrlInput(urlInput);
  if (!normalized) {
    return "";
  }
  if (fullPath) {
    return normalized;
  }
  return joinUrlSmart(normalized, endpointPath(apiType, model));
}

export function effectiveAuthMode(apiType: LlmApiType, mode: LlmAuthMode): Exclude<LlmAuthMode, "auto"> {
  if (mode !== "auto") {
    return mode;
  }
  if (apiType === "message") {
    return "x-api-key";
  }
  if (apiType === "gemini") {
    return "x-goog-api-key";
  }
  return "bearer";
}

function appendQueryKey(url: string, key: string): string {
  const parsed = splitUrlSafely(url);
  if (!parsed) {
    return `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`;
  }
  parsed.searchParams.set("key", key);
  return parsed.toString();
}

function maskQueryKey(url: string): string {
  const parsed = splitUrlSafely(url);
  if (!parsed || !parsed.searchParams.has("key")) {
    return url;
  }
  parsed.searchParams.set("key", "<KEY>");
  return parsed.toString();
}

export function parseCustomHeaders(raw: string): { readonly headers: Record<string, string>; readonly error: string | null } {
  const text = raw.trim();
  if (!text) {
    return { headers: {}, error: null };
  }
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { headers: {}, error: "自定义请求头必须是 JSON 对象，例如 {\"X-Trace\":\"demo\"}" };
    }
    const headers: Record<string, string> = {};
    for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
      if (typeof entry !== "string" && typeof entry !== "number" && typeof entry !== "boolean") {
        return { headers: {}, error: `请求头 ${name} 的值必须是字符串、数字或布尔值` };
      }
      headers[name] = String(entry);
    }
    return { headers, error: null };
  } catch {
    return { headers: {}, error: "自定义请求头不是合法 JSON" };
  }
}

function buildBody(apiType: LlmApiType, model: string, content: string): string | undefined {
  const prompt = content.trim() || "ping";
  switch (apiType) {
    case "chat":
      return JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 16,
        stream: false,
      });
    case "response":
      return JSON.stringify({
        model,
        input: prompt,
        max_output_tokens: 16,
      });
    case "message":
      return JSON.stringify({
        model,
        max_tokens: 16,
        messages: [{ role: "user", content: prompt }],
      });
    case "gemini":
      return JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 16 },
      });
    case "embedding":
      return JSON.stringify({ model, input: prompt });
    case "models":
      return undefined;
  }
}

export function buildLlmRequest(config: LlmRequestConfig): BuildSuccess | BuildFailure {
  if (!config.urlInput.trim()) {
    return { ok: false, error: "请先填写 Base URL 或完整 Endpoint URL" };
  }
  if (config.apiType === "gemini" && !config.model.trim()) {
    return { ok: false, error: "Gemini GenerateContent 需要填写模型名称" };
  }
  const custom = parseCustomHeaders(config.customHeaders);
  if (custom.error) {
    return { ok: false, error: custom.error };
  }
  let url = resolveTargetUrl(config.urlInput, config.fullPath, config.apiType, config.model.trim());
  if (!splitUrlSafely(url)) {
    return { ok: false, error: "URL 无法解析，请检查协议与域名" };
  }
  const authMode = effectiveAuthMode(config.apiType, config.authMode);
  let secretUrl: string | undefined;
  const headers: Record<string, string> = { Accept: JSON_HEADER };
  const key = config.key.trim();
  if (key) {
    if (authMode === "bearer") {
      headers.Authorization = `Bearer ${key}`;
    } else if (authMode === "x-api-key") {
      headers["x-api-key"] = key;
    } else if (authMode === "x-goog-api-key") {
      headers["x-goog-api-key"] = key;
    } else {
      url = appendQueryKey(url, key);
      secretUrl = url;
    }
  }
  if (config.apiType === "message") {
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }
  const body = buildBody(config.apiType, config.model.trim(), config.content);
  if (body) {
    headers["Content-Type"] = JSON_HEADER;
  }
  Object.assign(headers, custom.headers);
  return {
    ok: true,
    request: {
      url,
      previewUrl: secretUrl ? maskQueryKey(url) : url,
      secretUrl,
      method: body ? "POST" : "GET",
      headers,
      body,
      effectiveAuthMode: authMode,
    },
  };
}

export function buildModelsListRequest(
  config: Omit<LlmRequestConfig, "model" | "content">,
): BuildSuccess | BuildFailure {
  if (!config.urlInput.trim()) {
    return { ok: false, error: "请先填写 Base URL 或完整 Endpoint URL" };
  }
  const custom = parseCustomHeaders(config.customHeaders);
  if (custom.error) {
    return { ok: false, error: custom.error };
  }
  const normalized = normalizeUrlInput(config.urlInput);
  const baseUrl = config.fullPath ? stripKnownEndpointSuffix(normalized) : normalized;
  const modelsPath = config.apiType === "gemini" ? "/v1beta/models" : "/v1/models";
  let url = joinUrlSmart(baseUrl, modelsPath);
  if (!splitUrlSafely(url)) {
    return { ok: false, error: "URL 无法解析，请检查协议与域名" };
  }
  const authMode = effectiveAuthMode(config.apiType, config.authMode);
  let secretUrl: string | undefined;
  const headers: Record<string, string> = { Accept: JSON_HEADER };
  const key = config.key.trim();
  if (key) {
    if (authMode === "bearer") {
      headers.Authorization = `Bearer ${key}`;
    } else if (authMode === "x-api-key") {
      headers["x-api-key"] = key;
    } else if (authMode === "x-goog-api-key") {
      headers["x-goog-api-key"] = key;
    } else {
      url = appendQueryKey(url, key);
      secretUrl = url;
    }
  }
  if (config.apiType === "message" || authMode === "x-api-key") {
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }
  Object.assign(headers, custom.headers);
  return {
    ok: true,
    request: {
      url,
      previewUrl: secretUrl ? maskQueryKey(url) : url,
      secretUrl,
      method: "GET",
      headers,
      effectiveAuthMode: authMode,
    },
  };
}

export function classifyHttpStatus(status: number): LlmStatusKind {
  if (status >= 200 && status < 300) {
    return "alive";
  }
  if (status === 401) {
    return "invalid";
  }
  if (status === 402 || status === 429) {
    return "quota";
  }
  if (status === 403) {
    return "forbidden";
  }
  if (status === 404) {
    return "notfound";
  }
  if (status === 408 || status === 504) {
    return "timeout";
  }
  return "error";
}

export function statusLabel(kind: LlmStatusKind): string {
  switch (kind) {
    case "idle":
      return "待测试";
    case "running":
      return "测试中";
    case "alive":
      return "存活";
    case "invalid":
      return "401 无效";
    case "quota":
      return "402·429 额度 / 限流";
    case "forbidden":
      return "403 权限";
    case "notfound":
      return "404 模型 / 路径";
    case "timeout":
      return "超时";
    case "network":
      return "CORS / 网络拦截";
    case "error":
      return "请求失败";
  }
}

interface JsonRecord {
  readonly [key: string]: unknown;
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function textFromContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((entry) => {
        if (typeof entry === "string") {
          return entry;
        }
        const item = asRecord(entry);
        return typeof item?.text === "string" ? item.text : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export interface ParsedLlmResponse {
  readonly summary: string;
  readonly models: readonly string[];
}

function extractModelName(entry: unknown): string {
  if (typeof entry === "string") {
    return entry.replace(/^models\//, "").trim();
  }
  const record = asRecord(entry);
  if (!record) {
    return "";
  }
  const raw =
    (typeof record.id === "string" && record.id) ||
    (typeof record.model === "string" && record.model) ||
    (typeof record.name === "string" && record.name) ||
    "";
  return raw.replace(/^models\//, "").trim();
}

export function parseLlmResponse(apiType: LlmApiType, payload: unknown): ParsedLlmResponse {
  if (apiType === "models" && Array.isArray(payload)) {
    const models = Array.from(new Set(payload.map(extractModelName).filter(Boolean)));
    return {
      summary: `可用模型 ${models.length} 个${models.length ? `：${models.slice(0, 12).join(", ")}${models.length > 12 ? " …" : ""}` : ""}`,
      models,
    };
  }
  const root = asRecord(payload);
  if (!root) {
    return { summary: "", models: [] };
  }
  // Gemini returns top-level error JSON, and compatible gateways sometimes
  // return an error object with HTTP 200. Never present that as a live model.
  if (root.error) {
    return { summary: extractErrorSummary(JSON.stringify(payload)), models: [] };
  }
  if (apiType === "models") {
    const rawList = Array.isArray(root.data)
      ? root.data
      : Array.isArray(root.models)
        ? root.models
        : [];
    const models = Array.from(new Set(rawList.map(extractModelName).filter(Boolean)));
    return {
      summary: `可用模型 ${models.length} 个${models.length ? `：${models.slice(0, 12).join(", ")}${models.length > 12 ? " …" : ""}` : ""}`,
      models,
    };
  }
  if (apiType === "chat") {
    const choices = Array.isArray(root.choices) ? root.choices : [];
    const first = asRecord(choices[0]);
    const message = asRecord(first?.message);
    const summary = textFromContent(message?.content) || textFromContent(first?.text);
    return { summary, models: [] };
  }
  if (apiType === "response") {
    const outputText =
      typeof root.output_text === "string"
        ? root.output_text
        : Array.isArray(root.output)
          ? root.output
              .map((entry) => {
                const record = asRecord(entry);
                return Array.isArray(record?.content)
                  ? record.content.map((part) => textFromContent(asRecord(part)?.text)).join("")
                  : "";
              })
              .join("")
          : "";
    return { summary: outputText, models: [] };
  }
  if (apiType === "message") {
    return { summary: textFromContent(root.content), models: [] };
  }
  if (apiType === "gemini") {
    const candidates = Array.isArray(root.candidates) ? root.candidates : [];
    const first = asRecord(candidates[0]);
    const content = asRecord(first?.content);
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const summary = parts
      .map((entry) => {
        const record = asRecord(entry);
        return typeof record?.text === "string" ? record.text : "";
      })
      .join("\n");
    return { summary, models: [] };
  }
  if (apiType === "embedding") {
    const data = Array.isArray(root.data) ? root.data : [];
    const first = asRecord(data[0]);
    const embedding = Array.isArray(first?.embedding) ? first.embedding : [];
    return {
      summary: `Embedding ${data.length} 条${embedding.length ? ` · 维度 ${embedding.length}` : ""}`,
      models: [],
    };
  }
  return { summary: "", models: [] };
}

export function extractErrorSummary(rawText: string): string {
  const text = rawText.trim();
  if (!text) {
    return "服务端未返回响应体";
  }
  try {
    const payload: unknown = JSON.parse(text);
    const root = asRecord(payload);
    const error = asRecord(root?.error);
    const message = error?.message ?? root?.message ?? root?.detail;
    if (typeof message === "string" && message.trim()) {
      return message.trim();
    }
    const firstError = Array.isArray(root?.errors) ? asRecord(root.errors[0]) : null;
    if (typeof firstError?.message === "string") {
      return firstError.message;
    }
  } catch {
    // Plain-text errors are common for gateways and proxies.
  }
  return text.length > 360 ? `${text.slice(0, 360)}…` : text;
}

export function buildCurlCommand(request: BuiltLlmRequest, timeoutSeconds: number): string {
  const quote = (value: string): string => `'${value.replace(/'/g, "'\\''")}'`;
  const parts = [
    "curl",
    "-sS",
    "-X",
    request.method,
    quote(request.secretUrl ?? request.url),
    "--max-time",
    String(timeoutSeconds),
  ];
  for (const [name, value] of Object.entries(request.headers)) {
    parts.push("-H", quote(`${name}: ${value}`));
  }
  if (request.body) {
    parts.push("--data-raw", quote(request.body));
  }
  return parts.join(" \\\n  ");
}

export function splitApiKeys(raw: string): string[] {
  return raw
    .split(/[\n\r,;]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

export type LlmConnectionMode = "auto" | "proxy" | "direct";

/** Halo backend endpoint that performs the upstream request with SSRF guards. */
export const LLM_PROXY_ENDPOINT =
  "/apis/api.garden.halo.run/v1alpha1/tools/llm-probe";

export interface LlmProbePayload {
  readonly status: number;
  readonly latencyMs: number;
  readonly body: string;
  readonly contentType?: string;
}

/**
 * Localhost-style targets only exist on the visitor's own machine, so the
 * server-side proxy can never reach them. Auto mode must never route these
 * through the backend (Ollama, LM Studio, etc.).
 */
export function isLocalEndpoint(value: string): boolean {
  const parsed = splitUrlSafely(value);
  if (!parsed) {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".localhost")
  );
}

function normalizeProbePayload(raw: unknown): LlmProbePayload | null {
  const root = asRecord(raw);
  if (!root) {
    return null;
  }
  const status = Number(root.status);
  if (!Number.isFinite(status)) {
    return null;
  }
  return {
    status,
    latencyMs: Number.isFinite(Number(root.latencyMs)) ? Number(root.latencyMs) : 0,
    body: typeof root.body === "string" ? root.body : "",
    contentType:
      typeof root.contentType === "string" ? root.contentType : undefined,
  };
}

/**
 * Forward a built request through the Halo backend proxy. Returns the same
 * `{ status, body, latencyMs }` shape a direct fetch would expose so callers
 * can feed both paths into the identical response parser.
 */
export async function probeThroughLlmProxy(
  request: BuiltLlmRequest,
  signal?: AbortSignal,
): Promise<LlmProbePayload> {
  const response = await fetch(LLM_PROXY_ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": JSON_HEADER, Accept: JSON_HEADER },
    body: JSON.stringify({
      url: request.url,
      method: request.method,
      headers: request.headers,
      body: request.body ?? null,
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`服务端代理请求失败（HTTP ${response.status}）`);
  }
  const payload: unknown = await response.json();
  const normalized = normalizeProbePayload(payload);
  if (!normalized) {
    throw new Error("服务端代理返回了无法解析的响应");
  }
  return normalized;
}
