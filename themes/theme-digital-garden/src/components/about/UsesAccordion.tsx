import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { UsesCategory } from "../../types/garden";

export interface UsesAccordionProps {
  readonly categories: readonly UsesCategory[];
}

/** Accordion where every category can be open at once; first one starts expanded. */
export function UsesAccordion({ categories }: UsesAccordionProps) {
  const [open, setOpen] = useState<readonly string[]>(() =>
    categories.length > 0 ? [categories[0].id] : [],
  );

  const toggle = (id: string): void => {
    setOpen((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  return (
    <div className="flex flex-col gap-2">
      {categories.map((category) => {
        const isOpen = open.includes(category.id);
        const panelId = `uses-panel-${category.id}`;
        const buttonId = `uses-button-${category.id}`;
        return (
          <div
            key={category.id}
            className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] transition-colors hover:border-[var(--border-hover)]"
          >
            <button
              id={buttonId}
              type="button"
              onClick={() => toggle(category.id)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                {category.title}
                <span className="font-mono text-[11px] font-normal tabular-nums text-[var(--text-muted)]">
                  {category.items.length}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 ease-out ${
                  isOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="border-t border-[var(--border-hairline)]"
            >
              <ul className="divide-y divide-[var(--border-hairline)]">
                {category.items.map((item) => (
                  <li key={item.name} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                    <span className="text-right text-[var(--text-secondary)]">{item.spec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default UsesAccordion;
