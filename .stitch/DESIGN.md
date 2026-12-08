# Design System: Digital Garden — Personal Tech & Life Blog

## 1. Visual Theme & Atmosphere
A Swiss Minimalist digital garden combined with refined hairline-bordered Bento Grid surfaces — inspired by Linear, Vercel, Raycast, and top independent developer blogs. High information density without clutter: visual hierarchy relies on crisp typography, 1px hairline borders, and subtle tonal surface steps rather than heavy drop shadows or decorative noise.

- **Density:** Daily App Balanced → High-Density Scannable (6/10)
- **Layout Discipline:** Asymmetric Bento Grid on Home & About; focused `max-w-[720px]` reading column for long-form articles; 70/30 split stream for Memos; sticky-sidebar directory + 3–4 column grid for Navigation.
- **Motion:** Crisp CSS transitions (`150ms ~ 250ms ease-out`), hardware-accelerated (`transform` / `opacity` only), subtle `-2px` card hover lift and border brightening.

## 2. Color Palette & Roles (Seamless Light & Dark Modes)

### Light Mode (Warm Paper)
- **Canvas Paper** (`#FAFAFA`) — Primary page background
- **Pure Card** (`#FFFFFF`) — Primary Bento card and modal surface
- **Subtle Surface** (`#F4F4F5`) — Secondary surface, code blocks, hover fills, muted pills
- **Ink Primary** (`#18181B`) — Headings, primary copy, active nav text
- **Ink Secondary** (`#52525B`) — Body copy, article paragraphs, card summaries
- **Ink Muted** (`#A1A1AA`) — Metadata, timestamps, read-time, counters
- **Hairline Border** (`rgba(0, 0, 0, 0.08)`) — 1px structural borders and dividers

### Dark Mode (Deep Charcoal — Never Pure `#000000`)
- **Deep Charcoal** (`#09090B`) — Primary page background
- **Elevated Card** (`#111113`) — Primary Bento card and modal surface
- **Hover Surface** (`#18181B`) — Secondary surface, code blocks, interactive hover state
- **Ink Primary Dark** (`#F4F4F5`) — Headings, primary copy
- **Ink Secondary Dark** (`#A1A1AA`) — Body copy, card summaries
- **Ink Muted Dark** (`#71717A`) — Metadata, timestamps, counters
- **Hairline Border Dark** (`rgba(255, 255, 255, 0.08)`) — 1px structural borders

### Singular Accent
- **Cold Emerald** (`#10B981`, hover `#059669` light / `#34D399` dark) — Used with strict restraint for active navigation indicators, live status pulse dot, focused ring, link highlights, and primary CTAs only.

## 3. Typography Rules
- **Sans / Chinese & Latin UI & Body:** `Inter`, `PingFang SC`, `Noto Sans SC`, system-ui, sans-serif
  - Article reading body: `16px` (`1rem`), line-height `1.75`, optimized CJK/Latin spacing (`max-w-[720px]`)
  - Headlines: tight tracking (`-0.02em`), weight-driven hierarchy (`600`–`700`), never oversized screaming banners
- **Monospace Metadata & Code:** `JetBrains Mono`, `Fira Code`, monospace
  - Enforce `font-variant-numeric: tabular-nums` (`tabular-nums`) on all dates, counts, timestamps, site uptime days, read-times, and heatmap tooltips so numbers align cleanly.

## 4. Radius & Surface Tokens
- **Cards / Bento Panels:** `12px ~ 16px` (`rounded-xl` / `rounded-2xl`)
- **Buttons, Inputs & Command Items:** `8px` (`rounded-lg`)
- **Pills, Status Badges & Category Tags:** `9999px` (`rounded-full`)
- **Borders:** `1px solid` hairline borders (`border-black/[0.08] dark:border-white/[0.08]`), brightening subtly on hover (`hover:border-black/20 dark:hover:border-white/20`).

## 5. Component & Interaction Guidelines
- **Floating Glass Header:** Centered sticky/floating capsule or full-width bar with `backdrop-blur-md`, translucent surface (`bg-white/80 dark:bg-[#111113]/80`), left minimal brand mark/title, center 6 primary nav links (`首页`, `文章`, `工具箱`, `碎碎念`, `导航`, `关于`), right utility controls (`⌘K` Command Palette button, rotating sun/moon theme toggle, RSS link). Collapses on mobile (`< 768px`) to a clean floating bottom dock or mobile drawer without horizontal overflow.
- **Command Palette (`Cmd/Ctrl + K`):** Fuzzy search across article titles/summaries, toolbox mini-tools, navigation bookmarks, and memo tags; arrow-key navigation + Enter jump + quick actions (toggle theme, jump to page).
- **Toast Feedback:** Bottom-centered subtle pill Toast (`150ms ~ 250ms`) triggered on code copy, email copy, tool star toggle, and memo emoji reaction.
- **Empty & Truncation States:** `line-clamp-1` / `line-clamp-2` on long titles and URLs to preserve Bento alignment; friendly minimalist empty state with a "清除筛选" reset action.

## 6. Anti-Patterns (STRICTLY FORBIDDEN)
- NO neon purple/blue gradient backgrounds, glowing colored drop shadows, or decorative floating blobs.
- NO pure `#000000` black backgrounds.
- NO `Lorem ipsum`, "测试文章 1", or placeholder metric filler ("99.98% SLA").
- NO unrequested multi-colored badges — keep tags neutral zinc with subtle border, reserving `#10B981` for active/accent states.
- NO layout jumps or horizontal scroll on mobile viewports (`< 768px`).
