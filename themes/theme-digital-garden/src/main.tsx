import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import type { HaloInitialContext } from "./types/garden";

const DEFAULT_CONTEXT: HaloInitialContext = {
  routeHint: "home",
  siteTitle: "数字花园",
  siteSubtitle: "记录工程实践与日常",
  authorName: "林屿 · LinYu",
  tagline: "全栈工程师 / 数字花园主理人",
  statusText: "正在打磨个人数字花园",
  githubUrl: "https://github.com",
  email: "hello@digital-garden.dev",
  siteStartDate: "2024-03-18",
  defaultTheme: "system",
};

function readContext(): HaloInitialContext {
  const script = document.getElementById("halo-initial-context");
  try {
    const parsed = JSON.parse(script?.textContent?.trim() || "{}") as Partial<HaloInitialContext>;
    const hash = window.location.hash;
    if (hash && !parsed.routeHint) {
      if (/^#\/articles\/[^/?]+/.test(hash)) {
        const slug = decodeURIComponent(hash.replace(/^#\/articles\//, "").split("?")[0]);
        return { ...DEFAULT_CONTEXT, ...parsed, routeHint: "article", slug };
      }
      if (hash.startsWith("#/articles")) {
        return { ...DEFAULT_CONTEXT, ...parsed, routeHint: "articles" };
      }
    }
    return { ...DEFAULT_CONTEXT, ...parsed };
  } catch {
    return DEFAULT_CONTEXT;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root mount element");
}

createRoot(rootElement).render(
  <StrictMode>
    <App initialContext={window.__HALO_INITIAL_CONTEXT__ ?? readContext()} />
  </StrictMode>,
);
