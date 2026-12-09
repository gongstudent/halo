export type DiffCompareMode = "auto" | "json" | "text";

export interface DiffOptions {
  readonly mode: DiffCompareMode;
  readonly sortJsonKeys: boolean;
  readonly formatJson: boolean;
  readonly ignoreWhitespace: boolean;
}

export type DiffRowKind = "equal" | "add" | "remove";

export interface InlineSegment {
  readonly text: string;
  readonly changed: boolean;
}

export interface DiffRow {
  readonly kind: DiffRowKind;
  readonly leftLine: number | null;
  readonly rightLine: number | null;
  readonly text: string;
  readonly segments?: readonly InlineSegment[];
}

export interface PreparedSide {
  readonly text: string;
  readonly isJson: boolean;
  readonly jsonError?: string;
}

export interface DiffSummary {
  readonly rows: readonly DiffRow[];
  readonly added: number;
  readonly removed: number;
  readonly equal: number;
  readonly truncated: boolean;
  readonly leftMeta: PreparedSide;
  readonly rightMeta: PreparedSide;
}

const MAX_DP_CELLS = 4_000_000;

/** Recursively sort object keys while preserving array item order. */
export function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    const out: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      out[k] = sortJsonValue(v);
    }
    return out;
  }
  return value;
}

export function prepareCompareText(raw: string, options: DiffOptions): PreparedSide {
  const trimmed = raw.trim();
  const tryJson = options.mode === "json" || (options.mode === "auto" && /^[\[{]/.test(trimmed));
  if (tryJson && trimmed) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const normalized = options.sortJsonKeys ? sortJsonValue(parsed) : parsed;
      const formatted = options.formatJson
        ? JSON.stringify(normalized, null, 2)
        : JSON.stringify(normalized);
      return { text: formatted, isJson: true };
    } catch (error) {
      return {
        text: raw,
        isJson: false,
        jsonError: error instanceof Error ? error.message : "JSON 解析失败",
      };
    }
  }
  return { text: raw, isJson: false };
}

function splitLines(text: string): string[] {
  if (text === "") {
    return [];
  }
  return text.split(/\r?\n/);
}

function normalizeForLineCompare(line: string, ignoreWhitespace: boolean): string {
  return ignoreWhitespace ? line.replace(/\s+/g, " ").trim() : line;
}

function computeInlineSegments(
  leftLine: string,
  rightLine: string,
): { readonly left: readonly InlineSegment[]; readonly right: readonly InlineSegment[] } {
  if (leftLine === rightLine || Math.max(leftLine.length, rightLine.length) > 600) {
    return {
      left: [{ text: leftLine, changed: false }],
      right: [{ text: rightLine, changed: false }],
    };
  }
  let prefix = 0;
  const minLen = Math.min(leftLine.length, rightLine.length);
  while (prefix < minLen && leftLine[prefix] === rightLine[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    leftLine[leftLine.length - 1 - suffix] === rightLine[rightLine.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const buildSegments = (line: string): InlineSegment[] => {
    const segs: InlineSegment[] = [];
    if (prefix > 0) {
      segs.push({ text: line.slice(0, prefix), changed: false });
    }
    const mid = line.slice(prefix, line.length - suffix);
    if (mid) {
      segs.push({ text: mid, changed: true });
    }
    if (suffix > 0) {
      segs.push({ text: line.slice(line.length - suffix), changed: false });
    }
    return segs.length ? segs : [{ text: line, changed: false }];
  };
  return { left: buildSegments(leftLine), right: buildSegments(rightLine) };
}

function attachInlineHighlights(rows: DiffRow[]): DiffRow[] {
  const out = [...rows];
  let idx = 0;
  while (idx < out.length) {
    if (out[idx].kind !== "remove") {
      idx += 1;
      continue;
    }
    const removeStart = idx;
    while (idx < out.length && out[idx].kind === "remove") {
      idx += 1;
    }
    const removeEnd = idx;
    const addStart = idx;
    while (idx < out.length && out[idx].kind === "add") {
      idx += 1;
    }
    const addEnd = idx;
    const pairCount = Math.min(removeEnd - removeStart, addEnd - addStart);
    for (let offset = 0; offset < pairCount; offset += 1) {
      const remRow = out[removeStart + offset];
      const addRow = out[addStart + offset];
      const segs = computeInlineSegments(remRow.text, addRow.text);
      out[removeStart + offset] = { ...remRow, segments: segs.left };
      out[addStart + offset] = { ...addRow, segments: segs.right };
    }
  }
  return out;
}

export function computeDiff(leftRaw: string, rightRaw: string, options: DiffOptions): DiffSummary {
  const leftMeta = prepareCompareText(leftRaw, options);
  const rightMeta = prepareCompareText(rightRaw, options);

  const leftLines = splitLines(leftMeta.text);
  const rightLines = splitLines(rightMeta.text);
  const leftNorm = leftLines.map((line) => normalizeForLineCompare(line, options.ignoreWhitespace));
  const rightNorm = rightLines.map((line) => normalizeForLineCompare(line, options.ignoreWhitespace));

  let prefix = 0;
  while (
    prefix < leftNorm.length &&
    prefix < rightNorm.length &&
    leftNorm[prefix] === rightNorm[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < leftNorm.length - prefix &&
    suffix < rightNorm.length - prefix &&
    leftNorm[leftNorm.length - 1 - suffix] === rightNorm[rightNorm.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const rows: DiffRow[] = [];
  for (let i = 0; i < prefix; i += 1) {
    rows.push({ kind: "equal", leftLine: i + 1, rightLine: i + 1, text: rightLines[i] });
  }

  const midLeftCount = leftLines.length - prefix - suffix;
  const midRightCount = rightLines.length - prefix - suffix;
  let truncated = false;

  if (midLeftCount > 0 && midRightCount > 0) {
    if (midLeftCount * midRightCount <= MAX_DP_CELLS) {
      const cols = midRightCount + 1;
      const dp = new Int32Array((midLeftCount + 1) * cols);
      for (let i = midLeftCount - 1; i >= 0; i -= 1) {
        const li = prefix + i;
        for (let j = midRightCount - 1; j >= 0; j -= 1) {
          if (leftNorm[li] === rightNorm[prefix + j]) {
            dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
          } else {
            const down = dp[(i + 1) * cols + j];
            const right = dp[i * cols + (j + 1)];
            dp[i * cols + j] = down >= right ? down : right;
          }
        }
      }
      let i = 0;
      let j = 0;
      while (i < midLeftCount && j < midRightCount) {
        if (leftNorm[prefix + i] === rightNorm[prefix + j]) {
          rows.push({
            kind: "equal",
            leftLine: prefix + i + 1,
            rightLine: prefix + j + 1,
            text: rightLines[prefix + j],
          });
          i += 1;
          j += 1;
        } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
          rows.push({
            kind: "remove",
            leftLine: prefix + i + 1,
            rightLine: null,
            text: leftLines[prefix + i],
          });
          i += 1;
        } else {
          rows.push({
            kind: "add",
            leftLine: null,
            rightLine: prefix + j + 1,
            text: rightLines[prefix + j],
          });
          j += 1;
        }
      }
      while (i < midLeftCount) {
        rows.push({
          kind: "remove",
          leftLine: prefix + i + 1,
          rightLine: null,
          text: leftLines[prefix + i],
        });
        i += 1;
      }
      while (j < midRightCount) {
        rows.push({
          kind: "add",
          leftLine: null,
          rightLine: prefix + j + 1,
          text: rightLines[prefix + j],
        });
        j += 1;
      }
    } else {
      truncated = true;
      for (let i = 0; i < midLeftCount; i += 1) {
        rows.push({
          kind: "remove",
          leftLine: prefix + i + 1,
          rightLine: null,
          text: leftLines[prefix + i],
        });
      }
      for (let j = 0; j < midRightCount; j += 1) {
        rows.push({
          kind: "add",
          leftLine: null,
          rightLine: prefix + j + 1,
          text: rightLines[prefix + j],
        });
      }
    }
  } else {
    for (let i = 0; i < midLeftCount; i += 1) {
      rows.push({
        kind: "remove",
        leftLine: prefix + i + 1,
        rightLine: null,
        text: leftLines[prefix + i],
      });
    }
    for (let j = 0; j < midRightCount; j += 1) {
      rows.push({
        kind: "add",
        leftLine: null,
        rightLine: prefix + j + 1,
        text: rightLines[prefix + j],
      });
    }
  }

  for (let s = 0; s < suffix; s += 1) {
    const li = leftLines.length - suffix + s;
    const ri = rightLines.length - suffix + s;
    rows.push({
      kind: "equal",
      leftLine: li + 1,
      rightLine: ri + 1,
      text: rightLines[ri],
    });
  }

  const annotated = attachInlineHighlights(rows);
  let added = 0;
  let removed = 0;
  let equal = 0;
  for (const row of annotated) {
    if (row.kind === "add") added += 1;
    else if (row.kind === "remove") removed += 1;
    else equal += 1;
  }

  return { rows: annotated, added, removed, equal, truncated, leftMeta, rightMeta };
}

export function formatUnifiedDiff(rows: readonly DiffRow[]): string {
  const lines = ["--- 基准文本 (Original)", "+++ 对比文本 (Modified)"];
  for (const row of rows) {
    const marker = row.kind === "add" ? "+" : row.kind === "remove" ? "-" : " ";
    lines.push(`${marker}${row.text}`);
  }
  return lines.join("\n");
}
