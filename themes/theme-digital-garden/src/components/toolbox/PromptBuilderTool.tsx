import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { PROMPT_PRESETS } from "../../data/mockData";
import { CopyButton } from "./CopyButton";
import { ToolFrame } from "./ToolFrame";

export interface PromptBuilderToolProps {
  readonly onNotify: (message: string) => void;
}

interface Fields {
  readonly role: string;
  readonly context: string;
  readonly constraints: string;
  readonly outputFormat: string;
}

function compose(fields: Fields): string {
  const sections: readonly [string, string][] = [
    ["角色", fields.role],
    ["上下文", fields.context],
    ["约束", fields.constraints],
    ["输出格式", fields.outputFormat],
  ];
  return sections
    .filter(([, body]) => body.trim())
    .map(([title, body]) => `## ${title}\n${body.trim()}`)
    .join("\n\n");
}

export function PromptBuilderTool({ onNotify }: PromptBuilderToolProps) {
  const [presetId, setPresetId] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields>({
    role: "",
    context: "",
    constraints: "",
    outputFormat: "",
  });

  const preview = useMemo(() => compose(fields), [fields]);
  const charCount = preview.length;
  const activePreset = presetId ? PROMPT_PRESETS.find((p) => p.id === presetId) : undefined;

  const update = (key: keyof Fields) => (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPresetId(null);
    setFields((prev) => ({ ...prev, [key]: event.target.value }));
  };

  const applyPreset = (id: string): void => {
    const preset = PROMPT_PRESETS.find((p) => p.id === id);
    if (!preset) {
      return;
    }
    setPresetId(id);
    setFields({
      role: preset.role,
      context: preset.context,
      constraints: preset.constraints,
      outputFormat: preset.outputFormat,
    });
    onNotify(`已载入模板「${preset.name}」`);
  };

  const clearAll = (): void => {
    setPresetId(null);
    setFields({ role: "", context: "", constraints: "", outputFormat: "" });
  };

  const fieldList: readonly { key: keyof Fields; label: string; placeholder: string; rows: number }[] = [
    { key: "role", label: "角色", placeholder: "你是一位……", rows: 2 },
    { key: "context", label: "上下文", placeholder: "背景信息、输入数据、当前状态……", rows: 3 },
    { key: "constraints", label: "约束", placeholder: "必须遵守的规则、禁止事项……", rows: 3 },
    { key: "outputFormat", label: "输出格式", placeholder: "期望的结构，例如表格、分点、Markdown……", rows: 2 },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-[var(--text-muted)]">开发者模板</span>
          {PROMPT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              aria-pressed={presetId === preset.id}
              title={preset.description}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-all duration-150 active:scale-95 ${
                presetId === preset.id
                  ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {preset.name}
            </button>
          ))}
          {activePreset && (
            <span className="w-full text-[11px] text-[var(--text-muted)] sm:ml-1 sm:w-auto">
              {activePreset.description}
            </span>
          )}
        </div>

        <div className="grid gap-2.5">
          {fieldList.map((field) => (
            <label key={field.key} className="group block">
              <span className="mb-1 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                {field.label}
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {fields[field.key].length}
                </span>
              </span>
              <textarea
                value={fields[field.key]}
                onChange={update(field.key)}
                rows={field.rows}
                placeholder={field.placeholder}
                className="w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-sm leading-relaxed text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]"
              />
            </label>
          ))}
        </div>
      </div>

      <ToolFrame
        title="实时预览"
        hint={`${charCount} 字符`}
        actions={
          <>
            <button
              type="button"
              onClick={clearAll}
              className="h-8 rounded-lg px-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              清空
            </button>
            <CopyButton
              value={preview}
              label="复制 Prompt"
              disabled={!preview}
              onCopied={() => onNotify("Prompt 已复制到剪贴板")}
            />
          </>
        }
      >
        <pre className="m-0 max-h-[520px] min-h-[260px] overflow-auto whitespace-pre-wrap break-words py-3 pr-3 pl-3 font-mono text-[13px] leading-6 text-[var(--text-primary)]">
          {preview ? (
            preview
          ) : (
            <span className="text-[var(--text-muted)]">选择一个模板，或在左侧填写字段后在这里预览拼接结果。</span>
          )}
        </pre>
      </ToolFrame>
    </div>
  );
}

export default PromptBuilderTool;
