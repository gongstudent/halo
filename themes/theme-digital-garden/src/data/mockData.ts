import type {
  ArticleItem,
  BookmarkGroup,
  BookmarkItem,
  FriendLink,
  HeatmapDay,
  MemoItem,
  NowItem,
  TechStackGroup,
  TimelineEvent,
  ToolItem,
  UsesCategory,
} from "../types/garden";

/**
 * Curated showcase content for the Digital Garden theme.
 *
 * Everything here mirrors what the Halo content API returns so the theme
 * renders fully before the first real post is published. Site-level values
 * (author, tagline, status) are overridden at runtime by `settings.yaml`.
 */

export const DEFAULT_AUTHOR = {
  name: "林屿 · LinYu",
  tagline: "全栈工程师 / 数字花园主理人，记录架构实践与日常折腾",
  statusText: "正在南京写代码 · 打磨个人数字花园",
  githubUrl: "https://github.com/gongstudent",
  email: "hello@digital-garden.dev",
  siteStartDate: "2024-03-18",
  location: "南京",
} as const;

/* -------------------------------------------------------------------------- */
/*  Image helpers                                                             */
/* -------------------------------------------------------------------------- */

/** Deterministic placeholder photos; seeded so the layout never reflows between loads. */
export function photo(seed: string, width = 1280, height = 720): string {
  return `https://picsum.photos/seed/${seed}/${width}/${height}`;
}

/** Minimal SVG monogram avatar used when no avatar URL is configured. */
export const AUTHOR_AVATAR_SVG =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="24" fill="#10B981"/><text x="48" y="61" text-anchor="middle" font-family="Inter, PingFang SC, sans-serif" font-size="36" font-weight="700" fill="#FFFFFF">林</text></svg>',
  );

/**
 * Minimal inline SVG diagram encoded as a data URI. Used for small
 * architecture sketches inside articles where a photo would be misleading.
 */
function svgDiagram(title: string, body: string, height = 260): string {
  const width = 880;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" ` +
    `font-family="JetBrains Mono, Menlo, monospace">` +
    `<rect width="${width}" height="${height}" rx="16" fill="#FAFAFA"/>` +
    `<text x="32" y="42" font-size="15" font-weight="600" fill="#18181B">${title}</text>` +
    body +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replaceAll("(", "%28").replaceAll(")", "%29")}`;
}

/** A boxed node used by the diagrams below. */
function node(x: number, label: string, sub: string, sub2?: string): string {
  const lines = [sub, sub2 ?? ""].filter(Boolean);
  return (
    `<rect x="${x}" y="80" width="200" height="104" rx="12" fill="#FFFFFF" stroke="rgba(0,0,0,0.10)"/>` +
    `<text x="${x + 100}" y="108" text-anchor="middle" font-size="14" font-weight="600" fill="#18181B">${label}</text>` +
    lines
      .map(
        (line, i) =>
          `<text x="${x + 100}" y="${130 + i * 20}" text-anchor="middle" font-size="12" fill="#52525B">${line}</text>`,
      )
      .join("")
  );
}

function arrow(fromX: number, toX: number): string {
  return `<path d="M${fromX} 132 H${toX - 10}" stroke="#10B981" stroke-width="2"/><path d="M${toX - 10} 132 l-10 -5 v10 z" fill="#10B981"/>`;
}

const DIAGRAM_REQUEST_FLOW = svgDiagram(
  "图 1 · 一次请求在 WebFlux 管道中的流转",
  node(32, "RouterFunction", "按谓词匹配路由") +
    arrow(232, 296) +
    node(296, "HandlerFunction", "参数校验 / 鉴权") +
    arrow(496, 560) +
    node(560, "Service", "纯 Mono / Flux") +
    arrow(760, 824) +
    node(824, "R2DBC", "非阻塞 IO", "") ,
  300,
);

const DIAGRAM_INDEX = svgDiagram(
  "图 1 · 从主表派生二级索引",
  node(32, "extensions", "name · spec · labels", "JSON 存储，按 name 唯一") +
    arrow(232, 296) +
    node(296, "Indexer", "写入时同步维护", "单线程按主键有序") +
    arrow(496, 560) +
    node(560, "extensions.index", "selector → 主键集合", "内存索引 + 持久化") +
    arrow(760, 824) +
    node(824, "Query", "先命中索引再回表", "") ,
  300,
);

const DIAGRAM_K3S = svgDiagram(
  "图 1 · 家用 k3s 集群拓扑",
  node(32, "主路由", "192.168.50.1", "DHCP 静态租约") +
    arrow(232, 296) +
    node(296, "node-a · 树莓派 5", "8G · NVMe 256G", "control-plane + etcd") +
    arrow(496, 560) +
    node(560, "node-b · 旧笔记本", "i5 · 8G · SATA SSD", "agent + Longhorn") +
    arrow(760, 824) +
    node(824, "Tailscale", "出门在外接入", "WireGuard 组网") ,
  300,
);

/* -------------------------------------------------------------------------- */
/*  Articles                                                                  */
/* -------------------------------------------------------------------------- */

const ARTICLE_WEBFLUX: ArticleItem = {
  id: "a-webflux-backpressure",
  slug: "webflux-backpressure-in-practice",
  title: "WebFlux 背压实战：当数据库比上游慢三倍时发生了什么",
  summary:
    "一次线上排查记录：日志采集服务改成 WebFlux 之后 CPU 降了，但偶发 OOM。本文复盘如何用 limitRate 与 flatMap 并发参数把内存曲线拉平，并给出可复用的压测方法。",
  category: "技术实战",
  tags: ["Spring WebFlux", "Reactor", "R2DBC", "性能调优"],
  publishedAt: "2026-03-14",
  readMinutes: 12,
  featured: true,
  source: "garden",
  contentMarkdown: `## 起因：一条奇怪的内存曲线

把日志采集服务从 Spring MVC 迁到 WebFlux 之后，p99 延迟从 480ms 降到 190ms，CPU 也少了三分之一。本以为可以收工，结果 Grafana 上的堆内存曲线变成了规律的锯齿：每二十分钟左右爬到上限，然后一次 Full GC 掉下来。

> [!WARNING]
> 响应式不是“免费的吞吐”。它只是把等待换成了内存——当下游比上游慢时，多出来的数据一定会停在某个缓冲区里。

先把现象复现出来。用 wrk 以固定速率打一版只有 \`Mono.delay\` 的假接口，锯齿立刻出现，说明问题和数据库无关，而是**生产速率与消费速率不匹配**。

## 用 limitRate 把“推”变成可控的“拉”

Reactor 的 \`flatMap\` 默认并发度是 256，意味着它会同时向源头请求 256 条数据并保持订阅。下游慢的时候，这 256 条就是驻留在内存里的 256 个对象。

\`\`\`typescript
// 坏味道：并发无上限，下游一慢就堆积
flux
  .flatMap(item -> repository.save(item), 256)

// 改进：显式限制并发，并让上游按批补给
flux
  .flatMap(item -> repository.save(item), 8)
  .limitRate(64, 16)   // 每次最多请求 64 条，剩余 16 条时预取
\`\`\`

\`limitRate(prefetch, lowTide)\` 的第二个参数经常被忽略：它决定了在缓冲消耗到多少时触发下一次 \`request(n)\`。把它设成 prefetch 的 25% 左右，既能让上游持续有活干，又不会一次性灌满。

${DIAGRAM_REQUEST_FLOW}

## 定位真正的阻塞点

内存曲线平了，但偶尔还会出现 200ms 以上的抖动。用 \`Schedulers.onScheduleHook\` 打点后发现，\`repository.save\` 里混进了一个同步的 JSON 序列化。

\`\`\`bash
# 用 BlockHound 在测试阶段就把阻塞调用揪出来
./gradlew test -Dreactor.blockhound.integration=true
# 输出示例：
# Blocking call! java.io.FileOutputStream#write
#   at com.example.LogCollector.persist(LogCollector.java:88)
\`\`\`

解决方式很朴素：把序列化挪到 \`Schedulers.boundedElastic()\`，或者干脆换成非阻塞的 \`DataBufferUtils\`。真正值得记录的是方法——**响应式代码里的阻塞点，靠读代码很难找全，靠工具一次就能定位**。

## 压测结果与参数选择

| flatMap 并发 | limitRate | 堆内存峰值 | p99 |
| --- | --- | --- | --- |
| 256（默认） | 无 | 1.9 GB | 190 ms |
| 32 | 128 / 32 | 780 MB | 210 ms |
| 8 | 64 / 16 | 410 MB | 235 ms |

最终选择了 8 并发 + 64/16 的组合。p99 高了 45ms，但服务可以在 1 GB 的容器里稳定运行，不再需要频繁扩缩容。

> [!TIP]
> 压测时一定要记录 \`flatMap\` 的并发度和 \`limitRate\` 的参数，这两组数字决定了响应式服务的内存上限，比 JVM 堆大小更有解释力。

## 小结

- 响应式的吞吐提升来自“不等待”，代价是内存中的缓冲。
- \`flatMap\` 的并发参数与 \`limitRate\` 是内存的第一道闸门。
- 用 BlockHound 在 CI 阶段拦截阻塞调用，比线上排查便宜得多。`,
};

const ARTICLE_INDEX: ArticleItem = {
  id: "a-extension-index",
  slug: "building-extension-index-on-postgres",
  title: "基于 PostgreSQL 为 Halo 扩展模型设计二级索引",
  summary:
    "Halo 的自定义模型以 JSON 存储，查询灵活但慢。本文介绍一种在写入路径上同步维护索引表、在读取路径上先查索引再回表的设计，并讨论一致性窗口与重建策略。",
  category: "架构思考",
  tags: ["Halo", "PostgreSQL", "索引设计", "R2DBC"],
  publishedAt: "2026-02-21",
  readMinutes: 15,
  featured: true,
  source: "garden",
  contentMarkdown: `## 问题：JSON 很灵活，但不擅长“按字段查”

Halo 把所有自定义模型统一放在 \`extensions\` 表里，\`spec\` 是一段 JSON。这带来很大的灵活性——插件可以自由定义模型——但代价是 \`WHERE spec->>'slug' = ?\` 这类查询需要全表扫描。

业务上真正高频的查询其实只有两类：按某个字段精确匹配，以及按标签筛选。于是思路很直接：**为这些高频字段单独维护一张索引表**。

\`\`\`sql
CREATE TABLE extensions (
  name        TEXT PRIMARY KEY,
  version     INTEGER NOT NULL,
  spec        JSONB    NOT NULL,
  labels      JSONB    NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE extensions_index (
  index_id    TEXT   NOT NULL,
  name        TEXT   NOT NULL,
  score       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (index_id, name)
);
\`\`\`

${DIAGRAM_INDEX}

## 写入路径：在同一个事务里维护

索引的准确性取决于它和主表是否一致。最简单的保证方式是在同一个事务里同时写两张表——R2DBC 支持把多个 \`Mono\` 组合进一个响应式事务。

\`\`\`java
@Transactional
public Mono<Unstructured> create(UnstoredExtension ext) {
  return repository.save(ext)
    .flatMap(saved -> indexer.onSave(saved).thenReturn(saved));
}
\`\`\`

\`indexer.onSave\` 是同步的、单线程的：它从 \`spec\` 中取出需要索引的字段，生成若干 \`(index_id, name)\` 对，批量 upsert 进 \`extensions_index\`。因为写索引和写主表在同一个事务里，要么一起成功，要么一起回滚，不会出现“主表有、索引没有”的中间状态。

## 读取路径：先查索引再回表

\`\`\`sql
-- 1. 命中索引，拿到主键集合（这一步只走索引，非常快）
SELECT name FROM extensions_index WHERE index_id = $1 ORDER BY score DESC LIMIT 20;

-- 2. 回表读取完整 JSON
SELECT * FROM extensions WHERE name = ANY($1);
\`\`\`

两步查询看似多了一次往返，但第一步是纯索引扫描，第二步是主键点查，整体耗时比全表扫描低一个数量级，而且随着数据量增长曲线平缓得多。

> [!NOTE]
> Halo 2.20 之后的 \`ReactiveExtensionClient\` 已经内置了 \`listBy\` 的索引查询入口，插件可以直接声明索引器而无需自己建表。本文的设计适用于更早的版本或者需要自定义打分排序的场景。

## 一致性窗口与重建

即使事务保证了强一致，仍有一种情况需要处理：**索引器本身升级了**。比如新增了一个需要索引的字段，历史数据不会自动补齐。解决办法是提供一个重建命令，按主键分批扫描主表并重新写入索引。

\`\`\`bash
# 按主键范围分批重建，避免长事务
haloctl extension index rebuild --type Post --batch-size 500 --concurrency 4
\`\`\`

> [!WARNING]
> 重建期间索引处于“新旧混合”状态，读取端应当容忍短暂的重复或缺失；如果业务不能接受，可以写到一张影子表再原子切换。

## 小结

- JSON 存储适合写多读少的灵活模型，高频查询字段应当独立索引。
- 在同一事务里维护索引表，可以获得强一致性，代价是写入放大。
- 索引器变更时一定要有可重入的分批重建方案。`,
};

const ARTICLE_K3S: ArticleItem = {
  id: "a-home-k3s",
  slug: "home-k3s-cluster-on-raspberry-pi",
  title: "折腾笔记：用树莓派 5 和一台旧笔记本搭家用 k3s 集群",
  summary:
    "把吃灰的旧笔记本和一块树莓派 5 组成三节点 k3s 集群，跑 Halo、Vaultwarden 和 Uptime Kuma。记录网络、存储、电源管理踩过的坑，以及每月电费到底多少。",
  category: "折腾笔记",
  tags: ["k3s", "树莓派", "Homelab", "自部署"],
  publishedAt: "2026-01-09",
  readMinutes: 10,
  source: "garden",
  contentMarkdown: `## 硬件清单

| 角色 | 设备 | 配置 | 功耗 |
| --- | --- | --- | --- |
| control-plane | 树莓派 5 | 8G RAM · 256G NVMe | 6 W |
| agent | 2016 款 ThinkPad | i5 · 8G · SATA SSD | 12 W |
| 接入 | Tailscale | 跑在主路由上 | — |

整套集群的日常功耗在 18W 左右，一天 0.4 度电，比一台 NAS 还省。

${DIAGRAM_K3S}

![集群机柜实拍，树莓派用亚克力壳固定在交换机上方](${photo("k3s-homelab-rack", 1200, 675)})

## 网络：先解决“谁是主路由”

第一版方案是把树莓派同时当作路由器，结果 DHCP 和 DNS 的配置互相打架，调试了一晚上。最后改成**主路由只做网关，树莓派只跑 k3s**，所有节点在主路由上绑定静态租约。

\`\`\`yaml
# /etc/rancher/k3s/config.yaml
write-kubeconfig-mode: "0644"
tls-san:
  - "node-a.lan"
  - "192.168.50.10"
node-label:
  - "node-role.kubernetes.io/control-plane=true"
disable:
  - traefik   # 改用宿主机上的 Caddy 统一处理入口
\`\`\`

> [!TIP]
> 树莓派一定要用有线网络。Wi-Fi 下 etcd 的心跳偶尔超过 2 秒，会被其它节点判定为失联并触发 leader 选举。

## 存储：Longhorn 还是 local-path

一开始装了 Longhorn，想把旧笔记本的 SSD 当分布式存储用。实际用下来，三副本在两台机器上根本凑不齐，读写延迟也明显变高。最后换回了 \`local-path\`，只对 Halo 的 PostgreSQL 和上传目录做定时的 \`restic\` 备份到一台移动硬盘。

\`\`\`bash
# 每天凌晨三点把关键目录备份到移动硬盘
0 3 * * * restic backup /var/lib/rancher/k3s/storage --tag halo \\
    && restic forget --keep-daily 7 --keep-weekly 4 --prune
\`\`\`

## 电源管理：别让笔记本合盖休眠

旧笔记本最大的问题是合盖之后会休眠，整个节点直接消失。

\`\`\`bash
# /etc/systemd/logind.conf
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleSuspendKey=ignore
\`\`\`

改完之后重启 \`systemd-logind\`，屏幕可以关掉，但机器不会睡。

## 跑了半年之后

集群目前跑了 Halo、Vaultwarden、Uptime Kuma 和一个 Redis。稳定性比预想中好，唯一的故障是一次 SD 卡损坏——这也是为什么现在所有节点都换成了 SSD 或 NVMe。

> [!NOTE]
> 家用集群的意义不在于算力，而在于让你在一个“可以随时弄坏”的环境里练习运维。`,
};

const ARTICLE_TYPESCRIPT: ArticleItem = {
  id: "a-ts- branded-types",
  slug: "typescript-branded-types-in-apis",
  title: "用 TypeScript 品牌类型给 API 边界加一道护栏",
  summary:
    "string 到处传，userId 和 postId 混用编译器不会报错。本文用一个两行的 Brand 工具类型，把运行时才会暴露的 ID 混用问题提前到编译期，并给出和 Zod 配合的实践。",
  category: "技术实战",
  tags: ["TypeScript", "类型体操", "Zod", "工程实践"],
  publishedAt: "2025-11-30",
  readMinutes: 9,
  source: "garden",
  contentMarkdown: `## 一个只会在凌晨三点出现的 Bug

重构评论模块时，我把 \`deleteComment(userId, postId)\` 的两个参数写反了。TypeScript 没有报错，测试也没覆盖到，上线后在“用户删除自己的评论”这一路径上把 post 表里的数据删了。

根本原因是 \`string\` 太宽容：\`userId\` 和 \`postId\` 在类型系统里是同一种东西。

\`\`\`typescript
declare const userId: string;
declare const postId: string;

function deleteComment(userId: string, postId: string) {
  /* ... */
}

deleteComment(postId, userId); // 编译通过，运行时灾难
\`\`\`

## 品牌：两行代码的护栏

\`\`\`typescript
type Brand<T, B extends string> = T & { readonly __brand: B };

type UserId = Brand<string, "UserId">;
type PostId = Brand<string, "PostId">;

function deleteComment(userId: UserId, postId: PostId) {
  /* ... */
}

deleteComment(postId, userId); // ❌ 类型 "PostId" 不能赋给 "UserId"
\`\`\`

品牌字段 \`__brand\` 只在类型层面存在，运行时没有任何开销。它解决的不是“值是否合法”，而是“值是否被用在了正确的地方”。

## 在边界处打标签

品牌不应该手动写，而应该在数据进入系统的边界处统一打上。Zod 的 \`.brand()\` 正好适合这件事。

\`\`\`typescript
import { z } from "zod";

const UserIdSchema = z.string().ulid().brand<"UserId">();
const PostIdSchema = z.string().ulid().brand<"PostId">();

type UserId = z.infer<typeof UserIdSchema>;
type PostId = z.infer<typeof PostIdSchema>;

// 路由层：解析请求参数并打标
const params = z.object({ userId: UserIdSchema, postId: PostIdSchema }).parse(req.params);
// 此后 params.userId 就是 UserId，传错位置会直接报错
\`\`\`

> [!NOTE]
> 品牌类型只能通过 schema 的 \`parse\` 产生，不要用 \`as UserId\` 强转——强转会绕过校验，让护栏形同虚设。

## 与 Prisma / Drizzle 配合

ORM 生成的类型通常是普通 \`string\`。可以在 selector 层做一次轻量映射，而不是去改生成代码。

\`\`\`typescript
const toUserId = (id: string) => UserIdSchema.parse(id);
const user = await db.user.findUnique({ where: { id: toUserId(input.id) } });
\`\`\`

> [!TIP]
> 只给真正会混用的 ID 打品牌：\`UserId\`、\`PostId\`、\`OrgId\` 这类同构的标识符。给所有字符串都加品牌只会让类型签名变得难以阅读。

## 小结

- 品牌类型把“ID 混用”从运行时错误提前到编译期，零运行时开销。
- 在 Zod schema 的 \`.brand()\` 处统一打标，避免手动强转。
- 克制使用：只给结构相同、语义不同的字段加品牌。`,
};

const ARTICLE_MODULAR_MONOLITH: ArticleItem = {
  id: "a-modular-monolith",
  slug: "modular-monolith-before-microservices",
  title: "架构思考：先把单体做“模块化”，再谈微服务",
  summary:
    "很多团队在单体还没划清边界时就 rush 到微服务，结果只是把方法调用换成了网络调用。本文讨论如何用模块化单体先把业务边界理清，并给出一个可以渐进迁移的判定清单。",
  category: "架构思考",
  tags: ["模块化单体", "DDD", "微服务", "团队协作"],
  publishedAt: "2025-09-18",
  readMinutes: 14,
  featured: true,
  source: "garden",
  contentMarkdown: `## 微服务解决的是组织问题，不是技术问题

“把单体拆成微服务”经常被当作性能或者稳定性问题的答案。但大多数时候，单体变慢是因为一条 N+1 查询，而不是因为它是一个单体。微服务真正擅长解决的，是**多个团队并行修改同一份代码时的协作冲突**。

如果团队规模还不到需要多团队并行，拆分带来的网络开销、分布式事务和可观测性成本，几乎一定大于收益。

## 模块化单体的三条规则

模块化单体的目标是：**在一个进程里，保持和微服务一样的边界纪律**。

1. **模块之间只能通过公开接口通信**，不允许跨模块直接访问对方的数据表。
2. **每个模块拥有自己的 schema**，表名带模块前缀，迁移脚本放在模块目录里。
3. **跨模块的事件用进程内事件总线**，不直接调用对方的服务类。

\`\`\`text
src/
├── orders/
│   ├── api/          # 对外暴露的接口与 DTO
│   ├── domain/       # 聚合根、实体、领域服务
│   ├── infra/        # 仓储实现、消息适配
│   └── migrations/   # 仅属于 orders 的 SQL
├── inventory/
│   ├── api/
│   ├── domain/
│   └── ...
└── shared/           # 只放真正通用的东西：钱、时间、ID
\`\`\`

> [!WARNING]
> \`shared/\` 目录是模块化单体最容易腐化的地方。一旦它开始出现 \`OrderHelper\`、\`InventoryUtil\`，就说明有两个模块在偷偷耦合。

## 用 ArchUnit 把纪律写进 CI

口头约定一定会被打破。把规则写成单元测试，是保持边界最便宜的方式。

\`\`\`java
@AnalyzeClasses(packages = "com.example.shop")
class ModuleBoundaryTest {

  @ArchTest
  static final ArchRule modules_only_talk_through_api =
    noClasses().that().resideInAPackage("..orders..")
      .should().dependOnClassesThat()
      .resideInAnyPackage("..inventory.domain..", "..inventory.infra..");

  @ArchTest
  static final ArchRule shared_has_no_business_logic =
    noClasses().that().resideInAPackage("..shared..")
      .should().haveSimpleNameEndingWith("Service");
}
\`\`\`

## 什么时候才真的需要拆

下面这份清单来自几次真实的拆分经历，满足三条以上再动手：

- 两个模块的发布节奏明显不同，互相等待成为常态；
- 某个模块的资源画像（CPU / 内存）和其它模块差异巨大，需要独立扩缩容；
- 不同模块需要不同的合规或数据驻留策略；
- 团队已经按业务线拆分，代码归属存在持续冲突。

> [!TIP]
> 模块化单体的公开接口（\`api/\` 目录）就是未来微服务的 API 草案。先把它们设计干净，拆分时只需要把进程内调用换成网络调用。

## 小结

- 微服务是组织协作工具，不是性能工具。
- 模块化单体用“接口 + 私有 schema + 事件”在一个进程里保持边界。
- 用 ArchUnit 把边界规则放进 CI，比写文档更可靠。
- 满足明确的拆分信号之后再拆，成本最低。`,
};

const ARTICLE_SSG: ArticleItem = {
  id: "a-ssg-theme-build",
  slug: "vite-theme-build-pipeline-for-halo",
  title: "折腾笔记：给 Halo 主题写一套 Vite 构建管线",
  summary:
    "Halo 主题 traditionally 用 Thymeleaf 一把梭。本文记录如何在一个主题里同时引入 Vite、React 和 Tailwind，让模板负责 SEO 与首屏，React 负责交互模块，并且不破坏 Halo 的插件机制。",
  category: "折腾笔记",
  tags: ["Vite", "Halo", "TailwindCSS", "主题开发"],
  publishedAt: "2025-06-02",
  readMinutes: 8,
  source: "garden",
  contentMarkdown: `## 为什么要混用两套渲染方式

Halo 的模板层是 Thymeleaf，服务端渲染对 SEO 和首屏非常友好。但像工具箱、碎碎念时间轴、命令面板这样的交互模块，用纯模板写会非常痛苦：状态散落在 DOM 里，事件监听层层嵌套。

所以采用的方案是**模板负责页面骨架和文章正文，React 负责挂载到 \`#root\` 的交互模块**。

\`\`\`html
<!-- templates/index.html -->
<div id="garden-root"
     data-route="home"
     data-site-title="数字花园"
     data-author="林屿"
     th:attr="data-posts=\${postsJson}"></div>
<script type="module" th:src="\${assetsPrefix + '/main.js'}"></script>
\`\`\`

## 构建产物如何交给 Halo

Halo 要求主题的静态资源放在 \`templates/assets/\` 下。Vite 的 \`outDir\` 直接指向这个目录，并且固定入口文件名，模板里就不需要读取 manifest。

\`\`\`typescript
// vite.config.ts
export default defineConfig({
  base: "/themes/theme-digital-garden/assets/",
  build: {
    outDir: "templates/assets",
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/main.tsx",
      output: {
        entryFileNames: "main.js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (info) =>
          info.name?.endsWith(".css") ? "main.css" : "assets/[name]-[hash][extname]",
      },
    },
  },
});
\`\`\`

> [!NOTE]
> \`emptyOutDir: true\` 会清空整个 \`templates/assets/\`，所以不要把其它手工维护的文件放在那里；字体和图标请放到 \`src/assets/\` 由 Vite 处理。

## 深色模式要和 Halo 后台保持一致

Halo 的 \`<html>\` 上没有统一的深色标记，所以主题自己在 \`localStorage\` 记录模式，并在 \`<html>\` 上切换 \`dark\` 类。关键是**在 React 挂载之前**就完成这个切换，否则首屏会闪一下白。

\`\`\`html
<script>
  (function () {
    var saved = localStorage.getItem("garden:theme");
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var mode = saved ? JSON.parse(saved) : "system";
    var dark = mode === "dark" || (mode === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", dark);
  })();
</script>
\`\`\`

## 小结

- 模板和 React 各司其职：SEO 交给 Thymeleaf，交互交给 React。
- 固定构建产物名称，省去读取 manifest 的麻烦。
- 深色模式的初始化必须发生在挂载之前，避免闪烁。`,
};

export const MOCK_ARTICLES: readonly ArticleItem[] = [
  ARTICLE_WEBFLUX,
  ARTICLE_INDEX,
  ARTICLE_K3S,
  ARTICLE_TYPESCRIPT,
  ARTICLE_MODULAR_MONOLITH,
  ARTICLE_SSG,
].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));

export const TOOL_CATEGORIES = ["全部", "开发调试", "文本处理", "效率换算", "AI 辅助"] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

/** Developer prompt presets shared by the Prompt Builder tool and the command palette. */
export const PROMPT_PRESETS: readonly {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly role: string;
  readonly context: string;
  readonly constraints: string;
  readonly outputFormat: string;
}[] = [
  {
    id: "code-review",
    name: "Code Review",
    description: "针对一段 diff 给出可执行的评审意见",
    role: "你是一位严谨的高级后端工程师，擅长发现隐藏的正确性与可维护性问题。",
    context: "下面是一个 Pull Request 的 diff，来自一个使用 Spring WebFlux + R2DBC 的内容管理系统的评论模块。",
    constraints:
      "只关注会影响正确性、并发安全或可观测性的问题；每条意见必须指明文件与行号；不要评论代码风格。",
    outputFormat:
      "按严重程度分组（阻塞 / 建议 / 可选），每条格式为：`文件:行号 — 问题 — 修复建议`，最多 8 条。",
  },
  {
    id: "architecture-spec",
    name: "Architecture Spec",
    description: "把一段需求扩写成可评审的技术方案",
    role: "你是一位有十年经验的后端架构师，擅长在约束中做取舍。",
    context: "需求：为个人博客增加一个“按标签聚合的订阅推送”功能，用户可以订阅若干标签，当有新文章命中时收到邮件。",
    constraints:
      "技术栈限定为 Halo 2.x 插件 + PostgreSQL；日活用户量级在千级；方案必须包含失败重试与幂等处理。",
    outputFormat:
      "输出一份 Markdown 技术方案，包含：背景与目标、整体设计（含一张 Mermaid 时序图）、数据模型、失败处理、上线步骤、风险与待确认项。",
  },
  {
    id: "bug-triage",
    name: "Bug Triage",
    description: "从一段日志和现象描述里快速定位可能原因",
    role: "你是一位擅长排查线上问题的 SRE，习惯用证据说话。",
    context:
      "现象：每天凌晨 3 点左右，服务会出现持续约 2 分钟的 5xx 尖峰，其它时间正常。日志里对应时间段有 `Connection prematurely closed BEFORE response`。",
    constraints: "先列出 3 个最可能的原因并按可能性排序；每个原因给出一个可以在 5 分钟内验证的命令或查询；不要臆测没有证据支撑的结论。",
    outputFormat: "使用表格：列分别为“可能原因 / 支持证据 / 验证方式 / 若成立的修复方案”。",
  },
];

export const MOCK_TOOLS: readonly ToolItem[] = [
  {
    id: "json-formatter",
    name: "JSON 格式化与校验",
    description: "格式化、压缩、校验 JSON，精确定位语法错误所在行",
    category: "开发调试",
    iconName: "Braces",
    interactiveId: "json-formatter",
    badge: "高频使用",
  },
  {
    id: "timestamp-converter",
    name: "时间戳双向转换",
    description: "Unix 秒 / 毫秒与本地时间、ISO 8601 互转，带实时时钟",
    category: "效率换算",
    iconName: "Clock",
    interactiveId: "timestamp-converter",
  },
  {
    id: "prompt-builder",
    name: "Prompt 模板拼接器",
    description: "按角色 / 上下文 / 约束 / 输出格式拼出结构化 Prompt",
    category: "AI 辅助",
    iconName: "MessageSquareCode",
    interactiveId: "prompt-builder",
  },
  {
    id: "base64-codec",
    name: "Base64 / URL 编解码",
    description: "UTF-8 安全的 Base64 与 URL 编码解码，支持一键互换",
    category: "文本处理",
    iconName: "Binary",
    interactiveId: "base64-codec",
  },
  {
    id: "uuid-generator",
    name: "UUID / ULID 生成器",
    description: "批量生成 UUID v4 与 ULID，可一键复制",
    category: "开发调试",
    iconName: "Fingerprint",
  },
  {
    id: "yaml-json-converter",
    name: "YAML ↔ JSON 互转",
    description: "在配置文件格式之间来回切换，保留键顺序",
    category: "文本处理",
    iconName: "ArrowLeftRight",
  },
  {
    id: "cron-explainer",
    name: "Cron 表达式解读",
    description: "把 Cron 表达式翻译成中文，并列出接下来 5 次执行时间",
    category: "效率换算",
    iconName: "CalendarClock",
  },
  {
    id: "regex-tester",
    name: "正则表达式测试",
    description: "实时高亮匹配结果，显示捕获组与执行耗时",
    category: "开发调试",
    iconName: "Regex",
  },
];

/** Crisp inline SVG used as memo photo placeholders; deterministic and offline-friendly. */
function memoSvg(seed: string, title: string, sub: string): string {
  const palettes: readonly [string, string, string][] = [
    ["#0F766E", "#CCFBF1", "#134E4A"],
    ["#1E3A5F", "#DBEAFE", "#0F2540"],
    ["#7C2D12", "#FFEDD5", "#431407"],
    ["#3F3F46", "#E4E4E7", "#18181B"],
  ];
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg, ink] = palettes[h % palettes.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">` +
    `<rect width="800" height="600" fill="${bg}"/>` +
    `<circle cx="620" cy="140" r="180" fill="${fg}" opacity="0.18"/>` +
    `<circle cx="120" cy="500" r="120" fill="${fg}" opacity="0.12"/>` +
    `<rect x="64" y="64" width="672" height="472" rx="28" fill="${fg}" opacity="0.92"/>` +
    `<text x="104" y="268" font-family="Inter, PingFang SC, sans-serif" font-size="40" font-weight="700" fill="${ink}">${title}</text>` +
    `<text x="104" y="322" font-family="JetBrains Mono, Menlo, monospace" font-size="22" fill="${ink}" opacity="0.7">${sub}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replaceAll("(", "%28").replaceAll(")", "%29")}`;
}

export const MOCK_MEMOS: readonly MemoItem[] = [
  {
    id: "memo-01",
    content:
      "把博客的评论模块从 `@Async` 迁到 `boundedElastic`，顺手用 BlockHound 扫了一遍，居然揪出三个藏在工具类里的 `FileInputStream`。响应式代码里的阻塞点，靠读代码真的找不全。\n\n> 工具不会让你写出更好的架构，但能让你少犯低级错误。",
    tags: ["Spring", "响应式"],
    createdAt: "2026-03-16 22:41",
    device: "MacBook Pro",
    location: "南京",
    reactions: [
      { emoji: "👍", count: 12 },
      { emoji: "💡", count: 7 },
      { emoji: "🔥", count: 2 },
    ],
  },
  {
    id: "memo-02",
    content:
      "地铁上重读《Designing Data-Intensive Applications》的流处理一章，看到“背压是把推模型变成拉模型”这句突然通了——原来上周 `flatMap` 的 OOM 是这么回事。#读书",
    tags: ["读书", "架构"],
    createdAt: "2026-03-10 08:12",
    device: "iPhone 16 Pro",
    location: "地铁二号线",
    images: [memoSvg("ddia", "DDIA", "第 11 章 · 流处理")],
    reactions: [
      { emoji: "💡", count: 18 },
      { emoji: "👍", count: 6 },
    ],
  },
  {
    id: "memo-03",
    content:
      "家里的树莓派跑了半年 k3s，今天第一次遇到 etcd 脑裂。起因是室友把路由器重启了，node-a 没来得及重新拿 IP。解决方式很土：给所有节点上静态租约，再把 `--leader-elect` 的超时调大一点。#Homelab",
    tags: ["Homelab", "k3s"],
    createdAt: "2026-02-27 21:05",
    device: "MacBook Pro",
    location: "南京",
    images: [
      photo("k3s-etcd-desk", 800, 600),
      memoSvg("etcd", "etcd", "leader elect · timeout"),
    ],
    reactions: [{ emoji: "🔥", count: 9 }],
  },
  {
    id: "memo-04",
    content:
      '发现一个很好用的 Zod 小技巧：`z.string().ulid().brand<"UserId">()`，两个参数位置写反会直接编译报错。再也不想在凌晨三点调 `deleteComment(postId, userId)` 了。#TypeScript',
    tags: ["TypeScript", "工程实践"],
    createdAt: "2026-02-03 14:30",
    device: "MacBook Air",
    location: "公司 · 河西",
    reactions: [
      { emoji: "👍", count: 21 },
      { emoji: "💡", count: 14 },
      { emoji: "🔥", count: 4 },
    ],
  },
  {
    id: "memo-05",
    content:
      "周末去了趟先锋书店，买了《程序员修炼之道》的纪念版。回来路上试了新到的 35mm 定焦，梧桐叶刚落完，光刚刚好。#生活 #摄影",
    tags: ["生活", "摄影"],
    createdAt: "2025-12-14 17:48",
    device: "iPhone 16 Pro",
    location: "先锋书店 · 五台山店",
    images: [
      photo("nanjing-bookstore-1", 800, 600),
      photo("nanjing-bookstore-2", 800, 600),
      photo("nanjing-bookstore-3", 800, 600),
      photo("plane-tree-street", 800, 600),
    ],
    reactions: [
      { emoji: "👍", count: 33 },
      { emoji: "🔥", count: 11 },
    ],
  },
  {
    id: "memo-06",
    content:
      "给 Halo 写主题的时候踩了个坑：Vite 的 `emptyOutDir` 会把 `templates/assets/` 整个清空，之前手工放进去的 favicon 就这么没了。结论：构建产物目录里不要放任何手工维护的东西。#Halo",
    tags: ["Halo", "Vite"],
    createdAt: "2025-11-22 23:10",
    device: "MacBook Pro",
    location: "南京",
    reactions: [{ emoji: "💡", count: 8 }],
  },
  {
    id: "memo-07",
    content:
      "把 ArchUnit 的模块边界规则接进 CI 之后，两周内拦下了 4 次跨模块直接访问 `domain` 的提交。比写十页架构文档管用。#工程实践",
    tags: ["工程实践", "架构"],
    createdAt: "2025-09-20 10:25",
    device: "MacBook Pro",
    location: "公司 · 河西",
    reactions: [{ emoji: "👍", count: 15 }],
  },
];

function bookmark(
  id: string,
  name: string,
  url: string,
  comment: string,
  tags: readonly string[],
): BookmarkItem {
  const host = new URL(url).hostname;
  return {
    id,
    name,
    url,
    comment,
    tags,
    faviconUrl: `https://www.google.com/s2/favicons?domain=${host}&sz=64`,
  };
}

export const MOCK_BOOKMARK_GROUPS: readonly BookmarkGroup[] = [
  {
    id: "ai",
    title: "AI 与大模型",
    description: "日常在用的模型、Prompt 资料与本地推理工具",
    items: [
      bookmark(
        "b-ai-1",
        "Anthropic Prompt Engineering",
        "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview",
        "把“先想再答”、XML 标签分隔这些技巧讲得最清楚的一份官方指南",
        ["免费", "高频使用"],
      ),
      bookmark(
        "b-ai-2",
        "LLM Pricing",
        "https://llm-price.com/",
        "查各家模型价格的第一站，表格干净，更新及时",
        ["免费"],
      ),
      bookmark(
        "b-ai-3",
        "Ollama",
        "https://ollama.com/",
        "在 MacBook 上一条命令跑起本地模型，写主题时用来做离线摘要",
        ["开源", "自部署"],
      ),
      bookmark(
        "b-ai-4",
        "Open WebUI",
        "https://openwebui.com/",
        "给 Ollama 配一个带历史记录和 RAG 的前端，家里 k3s 里常驻",
        ["开源", "自部署"],
      ),
    ],
  },
  {
    id: "dev",
    title: "开发文档与架构",
    description: "写代码时会反复翻的官方文档与架构参考资料",
    items: [
      bookmark(
        "b-dev-1",
        "Project Reactor 参考文档",
        "https://projectreactor.io/docs/core/release/reference/",
        "背压、调度器、Context 都讲得极细，排查响应式问题的第一站",
        ["免费", "高频使用"],
      ),
      bookmark(
        "b-dev-2",
        "Spring Framework 文档",
        "https://docs.spring.io/spring-framework/reference/",
        "WebFlux 与事务管理章节每次都要重读一遍",
        ["免费", "高频使用"],
      ),
      bookmark(
        "b-dev-3",
        "Halo 开发文档",
        "https://docs.halo.run/developer-guide/plugin/basics/structure",
        "写插件和主题时的唯一权威，索引器那章要细读",
        ["开源", "高频使用"],
      ),
      bookmark(
        "b-dev-4",
        "PostgreSQL 官方文档",
        "https://www.postgresql.org/docs/current/index.html",
        "JSONB 索引与 EXPLAIN 的细节都在这里，比任何二手教程可靠",
        ["免费"],
      ),
      bookmark(
        "b-dev-5",
        "web.dev",
        "https://web.dev/learn",
        "把浏览器渲染、INP、CLS 讲得最透的一套交互式课程",
        ["免费"],
      ),
    ],
  },
  {
    id: "design",
    title: "设计灵感",
    description: "做主题和整理 PPT 时会去逛的站点",
    items: [
      bookmark(
        "b-design-1",
        "Linear 官网",
        "https://linear.app/",
        "Swiss Minimalist 和 hairline border 的标杆，这个主题的视觉参考",
        ["免费"],
      ),
      bookmark(
        "b-design-2",
        "Raycast 官网",
        "https://www.raycast.com/",
        "暗色模式层次与渐变克制程度的教科书",
        ["免费"],
      ),
      bookmark(
        "b-design-3",
        "Mobbin",
        "https://mobbin.com/",
        "按交互模式检索真实产品截图，找空状态设计时特别好用",
        ["免费"],
      ),
    ],
  },
  {
    id: "selfhost",
    title: "效率与自部署",
    description: "Homelab 里常驻的服务与提升效率的小工具",
    items: [
      bookmark(
        "b-sh-1",
        "Uptime Kuma",
        "https://github.com/louislam/uptime-kuma",
        "自带漂亮状态页的服务监控，一条 docker 命令就能跑",
        ["开源", "自部署", "高频使用"],
      ),
      bookmark(
        "b-sh-2",
        "Tailscale",
        "https://tailscale.com/",
        "零配置组网，出门在外连家里集群全靠它",
        ["免费"],
      ),
      bookmark(
        "b-sh-3",
        "Excalidraw",
        "https://excalidraw.com/",
        "手绘风格的架构图工具，画完直接导出 SVG 塞进文章",
        ["开源", "高频使用"],
      ),
      bookmark(
        "b-sh-4",
        "Excalidraw Libraries",
        "https://libraries.excalidraw.com/",
        "社区维护的 Excalidraw 图标库，AWS 与 k8s 图标一应俱全",
        ["免费"],
      ),
    ],
  },
];

/* -------------------------------------------------------------------------- */
/*  About page                                                                */
/* -------------------------------------------------------------------------- */

export const MOCK_NOW_ITEMS: readonly NowItem[] = [
  { label: "在读", title: "《Designing Data-Intensive Applications》第 11 章", status: "进行中", progress: 62 },
  { label: "在做", title: "数字花园 Halo 主题 · 工具箱与命令面板", status: "进行中", progress: 78 },
  { label: "在学", title: "Rust 异步运行时与 tokio 源码", status: "刚起步", progress: 18 },
  { label: "爱好", title: "35mm 胶片扫描与南京街拍", status: "持续中", progress: 40 },
];

export const MOCK_TECH_STACK: readonly TechStackGroup[] = [
  {
    title: "语言",
    items: [
      { name: "TypeScript", note: "主力前端语言，品牌类型与 Zod 重度用户" },
      { name: "Java", note: "后端主力，Spring WebFlux / R2DBC" },
      { name: "SQL", note: "PostgreSQL 索引设计与查询调优" },
      { name: "Rust", note: "学习中，写过一个小型 CLI 工具" },
    ],
  },
  {
    title: "框架",
    items: [
      { name: "Spring Boot", note: "WebFlux、Security、Data R2DBC" },
      { name: "React 19", note: "函数组件 + Hooks，这个主题的基础" },
      { name: "Vite", note: "所有前端项目的构建工具" },
      { name: "Tailwind CSS", note: "v4，CSS 变量驱动的主题系统" },
    ],
  },
  {
    title: "基础设施",
    items: [
      { name: "PostgreSQL", note: "JSONB + 索引器方案的主力数据库" },
      { name: "k3s", note: "家用集群，跑 Halo 与周边服务" },
      { name: "Docker", note: "本地开发与插件打包" },
      { name: "Tailscale", note: "远程接入 Homelab" },
    ],
  },
  {
    title: "工具",
    items: [
      { name: "IntelliJ IDEA", note: "Java 开发主力 IDE" },
      { name: "Cursor", note: "TypeScript 与配置文件" },
      { name: "BlockHound", note: "拦截响应式代码里的阻塞调用" },
      { name: "Excalidraw", note: "画架构图" },
    ],
  },
];

export const MOCK_USES: readonly UsesCategory[] = [
  {
    id: "hardware",
    title: "硬件",
    items: [
      { name: "MacBook Pro 14", spec: "M3 Pro · 36G · 1T" },
      { name: "MacBook Air 13", spec: "M2 · 16G，通勤携带" },
      { name: "树莓派 5", spec: "8G · 256G NVMe，k3s control-plane" },
      { name: "iPhone 16 Pro", spec: "自然钛色" },
      { name: "Keychron K3 Pro", spec: "矮轴 · 茶轴 · 蓝牙" },
    ],
  },
  {
    id: "desk",
    title: "桌面",
    items: [
      { name: "显示器", spec: "27 寸 4K · 竖屏放文档" },
      { name: "升降桌", spec: "140 × 70 · 站坐切换" },
      { name: "台灯", spec: "明基 ScreenBar Halo" },
      { name: "麦克风", spec: "Shure MV7 · 视频会议" },
    ],
  },
  {
    id: "software",
    title: "日常软件",
    items: [
      { name: "Raycast", spec: "剪贴板历史、窗口管理与脚本" },
      { name: "Obsidian", spec: "所有文章的初稿都在这里" },
      { name: "Tower", spec: "Git 客户端，看 diff 更清楚" },
      { name: "Proxyman", spec: "抓包与 Mock 接口" },
      { name: "IINA", spec: "macOS 上的视频播放器" },
    ],
  },
];

export const MOCK_TIMELINE: readonly TimelineEvent[] = [
  {
    year: "2026",
    title: "开始打磨数字花园主题",
    description: "把 Halo 主题重写成 Vite + React 的模块化结构，顺便搭起家用 k3s 集群。",
  },
  {
    year: "2025",
    title: "负责评论与通知模块的响应式改造",
    description: "把核心服务从 Spring MVC 迁到 WebFlux，p99 延迟下降 60%，并用 ArchUnit 固化模块边界。",
  },
  {
    year: "2024",
    title: "开始写公开的技术博客",
    description: "从私人的 Obsidian 笔记里挑出值得公开的部分，搭建第一版 Halo 站点。",
  },
  {
    year: "2023",
    title: "成为一名全栈工程师",
    description: "加入一家做协作工具的创业公司，同时负责 Java 后端与 React 前端。",
  },
  {
    year: "2022",
    title: "毕业于南京某高校计算机系",
    description: "毕业设计是基于 React 的在线协作文档编辑器。",
  },
];

export const MOCK_FRIEND_LINKS: readonly FriendLink[] = [
  {
    name: "三七 · 一个人的技术博客",
    url: "https://example.com/sanqi",
    bio: "后端工程师，写 Kafka 与分布式系统的中文博客",
  },
  {
    name: "Mochi Notes",
    url: "https://example.com/mochi",
    bio: "前端开发，专注浏览器渲染性能与设计系统",
  },
  {
    name: "荒岛书屋",
    url: "https://example.com/island",
    bio: "读书、旅行与胶片摄影",
  },
  {
    name: "Zero 配置",
    url: "https://example.com/zero",
    bio: "Homelab 玩家，记录各种自部署服务",
  },
  {
    name: "南方的风",
    url: "https://example.com/southwind",
    bio: "Java 工程师，关注 JVM 调优与问题排查",
  },
  {
    name: "白噪音实验室",
    url: "https://example.com/noise",
    bio: "独立开发者，做一款效率工具",
  },
];

/* -------------------------------------------------------------------------- */
/*  Heatmap                                                                   */
/* -------------------------------------------------------------------------- */

/** 52 weeks · matches the full-size `HeatmapGrid` (which renders up to 364 cells). */
export const HEATMAP_WEEKS = 52;
export const HEATMAP_DAYS = HEATMAP_WEEKS * 7;

function toDayKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Deterministic pseudo-random in [0, 1); same input always yields the same number. */
function seeded(seed: number): number {
  let t = seed + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Builds a deterministic daily activity grid ending today.
 *
 * Real article and memo dates are folded in first; a stable pseudo-random
 * baseline then fills the remaining days so the grid shows a believable
 * writing rhythm (quieter on weekends, with a few busy streaks). Days before
 * the first real record stay empty so the chart reads as "since I started".
 */
export function generateHeatmapDays(
  articles: readonly ArticleItem[],
  memos: readonly MemoItem[],
  today: Date = new Date(),
): readonly HeatmapDay[] {
  // Work in whole-day UTC integers so DST transitions can never shorten the window.
  const DAY_MS = 86_400_000;
  const todayNoon = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const start = new Date(todayNoon - (HEATMAP_DAYS - 1) * DAY_MS);
  const startKey = toDayKey(start);
  const endKey = toDayKey(new Date(todayNoon));

  type MutableDay = { date: string; count: number; articles: number; memos: number };
  const byDate = new Map<string, MutableDay>();
  const dayFor = (key: string): MutableDay => {
    let day = byDate.get(key);
    if (!day) {
      day = { date: key, count: 0, articles: 0, memos: 0 };
      byDate.set(key, day);
    }
    return day;
  };

  // Baseline cadence only kicks in once the garden has real content.
  // (Explicit annotation keeps TS from narrowing to `null` inside the closure.)
  let firstReal = null as string | null;
  const markReal = (key: string): void => {
    if (firstReal === null || key < firstReal) {
      firstReal = key;
    }
  };

  for (const article of articles) {
    if (article.publishedAt >= startKey && article.publishedAt <= endKey) {
      const day = dayFor(article.publishedAt);
      day.articles += 1;
      day.count += 1;
      markReal(article.publishedAt);
    }
  }

  for (const memo of memos) {
    const key = memo.createdAt.slice(0, 10);
    if (key >= startKey && key <= endKey) {
      const day = dayFor(key);
      day.memos += 1;
      day.count += 1;
      markReal(key);
    }
  }

  const days: HeatmapDay[] = [];
  const cursor = new Date(start);
  for (let offset = 0; offset < HEATMAP_DAYS; offset += 1) {
    const key = toDayKey(cursor);
    const real = byDate.get(key);
    if (real) {
      days.push({ ...real });
    } else if (firstReal !== null && key >= firstReal) {
      const weekday = cursor.getUTCDay();
      const roll = seeded(offset * 7919 + Number(key.slice(5, 7)) * 131);
      // Weekends are quieter; weekdays show a steady 3–4 day a week cadence.
      const active = weekday === 0 || weekday === 6 ? roll < 0.18 : roll < 0.42;
      const memosToday = active ? (roll < 0.08 ? 2 : 1) : 0;
      days.push({ date: key, count: memosToday, articles: 0, memos: memosToday });
    } else {
      days.push({ date: key, count: 0, articles: 0, memos: 0 });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
}
