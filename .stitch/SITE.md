# Project Constitution: Digital Garden Halo 2 Theme (`theme-digital-garden`)

## 1. Core Identity
- **Project Name:** 数字花园 · Digital Garden (`theme-digital-garden`)
- **Target Integration:** Standard Halo 2.x Theme under `themes/theme-digital-garden/` (Thymeleaf shell + Vite + React + TypeScript + Tailwind CSS + `lucide-react`)
- **Mission:** Deliver a cohesive, minimalist, high-density personal tech & life blog showcase that consumes live Halo Content APIs (`/apis/api.content.halo.run/v1alpha1/*`) and enriches them with curated Chinese developer content across 6 interactive modules.
- **Target Audience:** Independent developers, technical readers, and personal blog visitors.
- **Voice:** Restraint, clarity, engineering rigor mixed with warm everyday notes.

## 2. Visual Language
- **Vibe:** Swiss Minimalist · Hairline Bento · Warm Paper / Deep Charcoal
- **Design System Source:** `.stitch/DESIGN.md`

## 3. Architecture & File Structure
```text
themes/theme-digital-garden/
├── theme.yaml                  # Halo 2 Theme manifest (metadata.name: theme-digital-garden, requires >=2.26.0)
├── settings.yaml               # Theme settings (bio, status text, GitHub/Email, start date)
├── package.json                # React 19, Lucide React, Tailwind CSS, Vite, TypeScript
├── vite.config.ts              # Builds modular React SPA into templates/assets/main.js & main.css
├── tsconfig.json
├── templates/
│   ├── layout.html             # Declares th:fragment="html(head, content)"
│   ├── index.html              # Mounts #root + injects Halo site/posts context
│   ├── archives.html           # Mounts #root with initial route "articles"
│   ├── post.html               # Mounts #root with initial route "article" + real Halo post HTML/spec
│   ├── categories.html / category.html / tags.html / tag.html / page.html
│   ├── error/404.html / error/error.html
│   └── assets/                 # Vite build output served at /themes/theme-digital-garden/assets/
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css               # Design tokens (light/dark CSS vars + tabular-nums + Markdown prose)
    ├── types/garden.ts         # Strict Readonly TypeScript interfaces
    ├── data/mockData.ts        # Realistic Chinese developer articles (>=5), tools (>=6), memos (>=5), bookmarks (3 groups, >=12), about/now/uses/timeline
    ├── hooks/                  # useTheme, useToast, useCommandPalette, useHaloPosts, useLocalStorage
    ├── components/
    │   ├── layout/             # FloatingHeader, MobileDock, CommandPaletteModal, MinimalFooter, ToastHost
    │   ├── common/             # BentoCard, HeatmapGrid, LightboxModal, MarkdownRenderer (line numbers + copy + Callout + TOC extraction)
    │   └── toolbox/            # Interactive JsonFormatterTool, TimestampConverterTool, PromptBuilderTool, etc.
    └── pages/
        ├── HomePage.tsx        # Module 0: Bento Grid dashboard
        ├── ArticlesPage.tsx    # Module 1a: Filterable timeline / card view grouped by year
        ├── ArticleDetailPage.tsx # Module 1b: Reading progress bar, 720px prose, sticky TOC, prev/next, like/share
        ├── ToolboxPage.tsx     # Module 2: Filterable 3-col tools + starred persistence + interactive workspaces
        ├── MemosPage.tsx       # Module 3: 70/30 split timeline + sticky stats/heatmap/tags + emoji reactions + lightbox
        ├── NavigationPage.tsx  # Module 4: Sticky category index + 3-4 col bookmarks with favicon fallback + search/tag filter
        └── AboutPage.tsx       # Module 5: Bento personal card (Intro, Now, Tech Stack, Uses accordion, Timeline, Copy Email, Friend Links)
```

## 4. Live Sitemap & Routing Strategy
- HashRouter (`#/`, `#/articles`, `#/articles/:slug`, `#/toolbox`, `#/memos`, `#/navigation`, `#/about`) ensures zero 404s on `F5` refresh in Halo 2 while native Halo URLs (`/`, `/archives`, `/archives/:slug`, `/categories/*`, `/tags/*`, `/page/*`) map cleanly to the corresponding view and live Halo Content API posts!
- Top Floating Glass Header links (6 modules):
  1. `首页` (`#/`)
  2. `文章` (`#/articles`)
  3. `工具箱` (`#/toolbox`)
  4. `碎碎念` (`#/memos`)
  5. `导航` (`#/navigation`)
  6. `关于` (`#/about`)
- Plus `⌘K` Command Palette, Theme Toggle, and RSS link (`/feed.xml` or RSS modal/feed fallback).

## 5. Quality Gates (stitch-build react-components checklist)
- Every component & page has a `Readonly` `[ComponentName]Props` interface (where props exist) and clean modular structure (`src/components/`, `src/hooks/`, `src/data/mockData.ts`, `src/pages/`).
- Every color class supports seamless `dark:` / semantic CSS variable theming.
- `tsc --noEmit` and `vite build` pass with zero errors.
- Live verification in Halo `personal-blog-preview` (`http://127.0.0.1:18090`) across desktop & mobile viewports, dark/light modes, `⌘K` search, interactive tools, article TOC/code-copy/lightbox, memos emoji reaction, and real Halo post rendering.
