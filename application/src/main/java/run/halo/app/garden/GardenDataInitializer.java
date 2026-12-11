package run.halo.app.garden;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.extension.Extension;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;

@Slf4j
@Component
public class GardenDataInitializer implements ApplicationListener<ApplicationReadyEvent> {

    static final String BUILT_IN_TOOLS_VERSION_ANNOTATION = "garden.halo.run/built-in-tools-version";
    static final String BUILT_IN_TOOLS_VERSION = "5";
    static final String DEFAULT_BIO =
            "你好，我是林间码农。白天在南京写 Java 和 TypeScript，晚上在自家阳台上的 k3s 集群里折腾各种自部署服务。我相信好的软件来自对细节的克制：少一层抽象，多一条测试；少一个依赖，多一段文档。这座数字花园用来记录那些值得被反复阅读的思考，以及一些不值得写成文章、但舍不得忘掉的日常。";
    private static final Set<String> RETIRED_BUILT_IN_TOOL_IDS = Set.of(
            "timestamp-converter",
            "prompt-builder",
            "base64-codec",
            "markdown-table",
            "color-palette",
            "token-estimator",
            "regex-tester",
            "jwt-decoder",
            "uuid-hash-generator");

    private final ReactiveExtensionClient client;

    public GardenDataInitializer(ReactiveExtensionClient client) {
        this.client = client;
    }

    @Override
    public void onApplicationEvent(ApplicationReadyEvent event) {
        seedGardenProfile()
                .then(seedIfEmpty(GardenMemo.class, this::seedMemos))
                .then(seedIfEmpty(GardenBookmark.class, this::seedBookmarks))
                .doOnError(error -> log.error("Failed to seed Digital Garden default data", error))
                .subscribe();
    }

    private Mono<Void> seedGardenProfile() {
        return client.countBy(GardenProfile.class, new ListOptions())
                .flatMap(count -> count == 0 ? seedProfile() : upgradeBuiltInTools());
    }

    private Mono<Void> upgradeBuiltInTools() {
        return client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)
                .filter(profile -> !BUILT_IN_TOOLS_VERSION.equals(
                        profile.getMetadata().getAnnotations() == null
                                ? null
                                : profile.getMetadata().getAnnotations().get(BUILT_IN_TOOLS_VERSION_ANNOTATION)))
                .flatMap(profile -> {
                    var spec = profile.getSpec();
                    if (spec.getTools() == null) {
                        spec.setTools(new ArrayList<>());
                    }
                    var existingToolIds = new HashSet<String>();
                    var upgradedTools = spec.getTools().stream()
                            .filter(tool -> !RETIRED_BUILT_IN_TOOL_IDS.contains(tool.getId()))
                            .filter(tool -> tool.getId() == null || existingToolIds.add(tool.getId()))
                            .collect(Collectors.toCollection(ArrayList::new));
                    newBuiltInTools().stream()
                            .filter(tool -> !existingToolIds.contains(tool.getId()))
                            .forEach(upgradedTools::add);
                    spec.setTools(upgradedTools);
                    if (spec.getBio() == null) {
                        spec.setBio(DEFAULT_BIO);
                    }
                    if (profile.getMetadata().getAnnotations() == null) {
                        profile.getMetadata().setAnnotations(new HashMap<>());
                    }
                    profile.getMetadata()
                            .getAnnotations()
                            .put(BUILT_IN_TOOLS_VERSION_ANNOTATION, BUILT_IN_TOOLS_VERSION);
                    return client.update(profile);
                })
                .then();
    }

    private <E extends Extension> Mono<Void> seedIfEmpty(Class<E> type, java.util.function.Supplier<Flux<E>> producer) {
        return client.countBy(type, new ListOptions())
                .flatMap(count ->
                        count == 0 ? producer.get().flatMap(client::create).then() : Mono.empty());
    }

    private Mono<Void> seedProfile() {
        return client.create(profile()).then();
    }

    private Flux<GardenMemo> seedMemos() {
        var now = Instant.now();
        return Flux.just(
                memo(
                        "default-memo-1",
                        "把 Halo 2 的扩展模型重新梳理了一遍，终于把碎碎念、书签和资料都搬进数字花园了。" + "接下来准备把首页的 Bento 布局再收紧一点。",
                        List.of("Halo", "数字花园", "重构"),
                        "MacBook Pro",
                        "杭州 · 西湖区",
                        List.of(),
                        32,
                        12,
                        5,
                        now.minus(2, ChronoUnit.HOURS)),
                memo(
                        "default-memo-2",
                        "今天把 Spring WebFlux 里一个偷偷 block 的调用找出来了。" + "响应式流里最怕的就是这种看似无害的阻塞，压测时才会暴露。",
                        List.of("Java", "WebFlux", "性能"),
                        "ThinkPad X1",
                        "公司 · 工位",
                        List.of(),
                        45,
                        18,
                        3,
                        now.minus(2, ChronoUnit.DAYS)),
                memo(
                        "default-memo-3",
                        "周末去了良渚，带了相机但只拍了几张。" + "比起记录，好像更享受坐在草地上发会儿呆。",
                        List.of("生活", "周末", "摄影"),
                        "iPhone 16 Pro",
                        "良渚古城遗址公园",
                        List.of(
                                "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee",
                                "https://images.unsplash.com/photo-1441974231531-c6227db76b6e"),
                        28,
                        6,
                        14,
                        now.minus(5, ChronoUnit.DAYS)),
                memo(
                        "default-memo-4",
                        "给工具箱加了一个 Prompt Builder。" + "其实提示词工程的本质还是把上下文、约束和输出格式说清楚，工具只是帮助不遗漏。",
                        List.of("AI", "Prompt", "工具箱"),
                        "MacBook Air",
                        "家 · 书房",
                        List.of(),
                        51,
                        27,
                        8,
                        now.minus(8, ChronoUnit.DAYS)),
                memo(
                        "default-memo-5",
                        "读到一句话：写作不是把想清楚的东西记下来，而是借写作把东西想清楚。" + "所以数字花园要先长起来，再慢慢修剪。",
                        List.of("阅读", "写作", "思考"),
                        "iPad Pro",
                        "家 · 阳台",
                        List.of(),
                        63,
                        33,
                        11,
                        now.minus(12, ChronoUnit.DAYS)),
                memo(
                        "default-memo-6",
                        "用 R2DBC 写分页查询时又踩了一次排序字段的坑。" + "索引没建对，explain 一看全表扫描，补上复合索引后世界安静了。",
                        List.of("数据库", "R2DBC", "踩坑"),
                        "ThinkPad X1",
                        "公司 · 工位",
                        List.of(),
                        22,
                        9,
                        4,
                        now.minus(16, ChronoUnit.DAYS)));
    }

    private Flux<GardenBookmark> seedBookmarks() {
        return Flux.just(
                bookmark(
                        "default-bookmark-1",
                        "dev",
                        "开发工具",
                        "日常写代码、调试和部署会用到的站点。",
                        1,
                        "Halo 官方文档",
                        "https://docs.halo.run",
                        "Halo 2 的扩展开发、主题和插件文档都在这里。",
                        List.of("Halo", "文档"),
                        "https://docs.halo.run/favicon.ico",
                        1),
                bookmark(
                        "default-bookmark-2",
                        "dev",
                        "开发工具",
                        "日常写代码、调试和部署会用到的站点。",
                        1,
                        "Spring",
                        "https://spring.io/projects/spring-boot",
                        "Spring Boot 与 WebFlux 的官方入口。",
                        List.of("Java", "Spring"),
                        "https://spring.io/favicon.ico",
                        2),
                bookmark(
                        "default-bookmark-3",
                        "dev",
                        "开发工具",
                        "日常写代码、调试和部署会用到的站点。",
                        1,
                        "MDN Web Docs",
                        "https://developer.mozilla.org",
                        "前端基础 API 查询最可靠的地方。",
                        List.of("前端", "文档"),
                        "https://developer.mozilla.org/favicon.ico",
                        3),
                bookmark(
                        "default-bookmark-4",
                        "dev",
                        "开发工具",
                        "日常写代码、调试和部署会用到的站点。",
                        1,
                        "GitHub",
                        "https://github.com",
                        "代码托管与开源项目发现。",
                        List.of("代码", "开源"),
                        "https://github.com/favicon.ico",
                        4),
                bookmark(
                        "default-bookmark-5",
                        "design",
                        "设计灵感",
                        "做界面和写作排版时收藏的参考。",
                        2,
                        "Dribbble",
                        "https://dribbble.com",
                        "界面细节与视觉风格灵感。",
                        List.of("设计", "灵感"),
                        "https://dribbble.com/favicon.ico",
                        1),
                bookmark(
                        "default-bookmark-6",
                        "design",
                        "设计灵感",
                        "做界面和写作排版时收藏的参考。",
                        2,
                        "Awwwards",
                        "https://www.awwwards.com",
                        "看优秀网站如何处理版式与动效。",
                        List.of("设计", "网站"),
                        "https://www.awwwards.com/favicon.ico",
                        2),
                bookmark(
                        "default-bookmark-7",
                        "design",
                        "设计灵感",
                        "做界面和写作排版时收藏的参考。",
                        2,
                        "Typewolf",
                        "https://www.typewolf.com",
                        "字体搭配与网页排版的灵感来源。",
                        List.of("字体", "排版"),
                        "https://www.typewolf.com/favicon.ico",
                        3),
                bookmark(
                        "default-bookmark-8",
                        "design",
                        "设计灵感",
                        "做界面和写作排版时收藏的参考。",
                        2,
                        "Coolors",
                        "https://coolors.co",
                        "快速生成和验证配色方案。",
                        List.of("配色", "工具"),
                        "https://coolors.co/favicon.ico",
                        4),
                bookmark(
                        "default-bookmark-9",
                        "reading",
                        "阅读与思考",
                        "长期订阅和反复回看的文章与博客。",
                        3,
                        "阮一峰的网络日志",
                        "https://www.ruanyifeng.com/blog/",
                        "每周科技动态与扎实的技术随笔。",
                        List.of("博客", "科技"),
                        "https://www.ruanyifeng.com/favicon.ico",
                        1),
                bookmark(
                        "default-bookmark-10",
                        "reading",
                        "阅读与思考",
                        "长期订阅和反复回看的文章与博客。",
                        3,
                        "The Pragmatic Engineer",
                        "https://newsletter.pragmaticengineer.com",
                        "从工程实践和行业视角看大型软件团队。",
                        List.of("工程", "Newsletter"),
                        "https://newsletter.pragmaticengineer.com/favicon.ico",
                        2),
                bookmark(
                        "default-bookmark-11",
                        "reading",
                        "阅读与思考",
                        "长期订阅和反复回看的文章与博客。",
                        3,
                        "Hacker News",
                        "https://news.ycombinator.com",
                        "技术圈热点与高质量讨论。",
                        List.of("社区", "科技"),
                        "https://news.ycombinator.com/favicon.ico",
                        3),
                bookmark(
                        "default-bookmark-12",
                        "reading",
                        "阅读与思考",
                        "长期订阅和反复回看的文章与博客。",
                        3,
                        "少数派",
                        "https://sspai.com",
                        "数字生活、效率工具与真实使用体验。",
                        List.of("效率", "生活"),
                        "https://sspai.com/favicon.ico",
                        4),
                bookmark(
                        "default-bookmark-13",
                        "reading",
                        "阅读与思考",
                        "长期订阅和反复回看的文章与博客。",
                        3,
                        "InfoQ 中文",
                        "https://www.infoq.cn",
                        "中文技术资讯与架构案例。",
                        List.of("架构", "资讯"),
                        "https://www.infoq.cn/favicon.ico",
                        5));
    }

    private static GardenMemo memo(
            String name,
            String content,
            List<String> tags,
            String device,
            String location,
            List<String> images,
            int thumbsUp,
            int idea,
            int fire,
            Instant publishedAt) {
        var metadata = new Metadata();
        metadata.setName(name);
        var spec = new GardenMemo.Spec();
        spec.setContent(content);
        spec.setTags(tags);
        spec.setDevice(device);
        spec.setLocation(location);
        spec.setImages(images);
        spec.setPublishedAt(publishedAt);
        spec.setThumbsUp(thumbsUp);
        spec.setIdea(idea);
        spec.setFire(fire);
        var memo = new GardenMemo();
        memo.setMetadata(metadata);
        memo.setSpec(spec);
        return memo;
    }

    private static GardenBookmark bookmark(
            String name,
            String groupId,
            String groupTitle,
            String groupDescription,
            int groupOrder,
            String bookmarkName,
            String url,
            String comment,
            List<String> tags,
            String faviconUrl,
            int order) {
        var metadata = new Metadata();
        metadata.setName(name);
        var spec = new GardenBookmark.Spec();
        spec.setGroupId(groupId);
        spec.setGroupTitle(groupTitle);
        spec.setGroupDescription(groupDescription);
        spec.setGroupOrder(groupOrder);
        spec.setName(bookmarkName);
        spec.setUrl(url);
        spec.setComment(comment);
        spec.setTags(tags);
        spec.setFaviconUrl(faviconUrl);
        spec.setOrder(order);
        var bookmark = new GardenBookmark();
        bookmark.setMetadata(metadata);
        bookmark.setSpec(spec);
        return bookmark;
    }

    static GardenProfile profile() {
        var metadata = new Metadata();
        metadata.setName(GardenProfile.DEFAULT_NAME);
        metadata.setAnnotations(Map.of(BUILT_IN_TOOLS_VERSION_ANNOTATION, BUILT_IN_TOOLS_VERSION));
        var spec = new GardenProfile.Spec();
        spec.setAuthorName("林间码农");
        spec.setBio(DEFAULT_BIO);
        spec.setTagline("把代码、文字和生活种成一座数字花园");
        spec.setStatusText("正在把 Halo 博客改造成可以慢慢生长的样子");
        spec.setLocation("杭州");
        spec.setAvatar("https://images.unsplash.com/photo-1535713875002-d1d0cf377fde");
        spec.setGithubUrl("https://github.com/halo-dev");
        spec.setEmail("hello@example.com");
        spec.setSiteStartDate("2023-04-18");
        spec.setEnableLlmProxy(true);

        spec.setTools(newBuiltInTools());

        spec.setNowItems(List.of(
                nowItem("正在读", "《纳瓦尔宝典》", "每天睡前读 20 页", 62),
                nowItem("正在写", "Halo 数字花园主题", "把内容模块和后台管理打通", 74),
                nowItem("正在学", "Rust 异步编程", "每周完成两个小练习", 35),
                nowItem("正在练", "周末长距离慢跑", "目标半程马拉松", 48)));

        spec.setTechStack(List.of(
                techGroup(
                        "前端", tech("React 19", "主题交互与组件化"), tech("TypeScript", "类型安全"), tech("Tailwind CSS", "原子化样式")),
                techGroup("后端", tech("Java 21", "主力语言"), tech("Spring WebFlux", "响应式服务"), tech("R2DBC", "响应式数据访问")),
                techGroup("工程", tech("Vite", "快速构建"), tech("Docker", "环境一致性"), tech("GitHub Actions", "持续集成"))));

        spec.setUses(List.of(
                uses(
                        "dev",
                        "开发设备",
                        usesItem("MacBook Pro 14\"", "M4 Pro / 24GB / 1TB"),
                        usesItem("ThinkPad X1 Carbon", "Linux 双系统备用机"),
                        usesItem("Dell U2723QE", "4K 显示器")),
                uses(
                        "software",
                        "软件工具",
                        usesItem("IntelliJ IDEA", "Java 开发主力"),
                        usesItem("VS Code", "前端与脚本"),
                        usesItem("Obsidian", "笔记与草稿")),
                uses(
                        "life",
                        "生活好物",
                        usesItem("Keychron K3", "矮轴机械键盘"),
                        usesItem("Sony A7C", "随身相机"),
                        usesItem("Hario V60", "手冲咖啡"))));

        spec.setTimeline(List.of(
                timeline("2026", "数字花园上线", "把散落在各处的工具、书签和生活记录收进一个地方。"),
                timeline("2025", "开始认真写作", "坚持每周至少写一篇技术或生活随笔。"),
                timeline("2024", "转向响应式架构", "在真实项目里实践 Spring WebFlux 与 R2DBC。"),
                timeline("2023", "搭建个人博客", "用 Halo 记录第一篇文章。")));

        spec.setFriendLinks(List.of(
                friend("Halo", "https://halo.run", "强大易用的开源建站工具。"),
                friend("阮一峰的网络日志", "https://www.ruanyifeng.com/blog/", "长期阅读的技术与科技随笔。"),
                friend("少数派", "https://sspai.com", "高效工作与品质生活。")));

        var profile = new GardenProfile();
        profile.setMetadata(metadata);
        profile.setSpec(spec);
        return profile;
    }

    private static List<GardenProfile.ToolItemDto> newBuiltInTools() {
        return List.of(
                tool("json-formatter", "JSON 格式化", "格式化、压缩和校验 JSON 数据。", "开发调试", "Braces", "json-formatter", "常用"),
                tool(
                        "llm-health-check",
                        "AI 接口测活",
                        "多 Key 分栏批量测试 Chat / Responses / Messages / Models / Gemini 等大模型接口连通性与延迟。",
                        "AI 辅助",
                        "Activity",
                        "llm-health-check",
                        "AI 测活"),
                tool(
                        "text-diff",
                        "JSON / 文本 Diff 对比",
                        "支持 JSON 按键排序格式化、逐行与行内差异高亮，并一键复制 Unified Diff。",
                        "文本处理",
                        "GitCompareArrows",
                        "text-diff",
                        "结构对比"));
    }

    private static GardenProfile.ToolItemDto tool(
            String id,
            String name,
            String description,
            String category,
            String iconName,
            String interactiveId,
            String badge) {
        var item = new GardenProfile.ToolItemDto();
        item.setId(id);
        item.setName(name);
        item.setDescription(description);
        item.setCategory(category);
        item.setIconName(iconName);
        item.setInteractiveId(interactiveId);
        item.setBadge(badge);
        return item;
    }

    private static GardenProfile.NowItemDto nowItem(String label, String title, String status, int progress) {
        var item = new GardenProfile.NowItemDto();
        item.setLabel(label);
        item.setTitle(title);
        item.setStatus(status);
        item.setProgress(progress);
        return item;
    }

    private static GardenProfile.TechStackGroupDto techGroup(String title, GardenProfile.TechStackItemDto... items) {
        var group = new GardenProfile.TechStackGroupDto();
        group.setTitle(title);
        group.setItems(List.of(items));
        return group;
    }

    private static GardenProfile.TechStackItemDto tech(String name, String note) {
        var item = new GardenProfile.TechStackItemDto();
        item.setName(name);
        item.setNote(note);
        return item;
    }

    private static GardenProfile.UsesCategoryDto uses(String id, String title, GardenProfile.UsesItemDto... items) {
        var category = new GardenProfile.UsesCategoryDto();
        category.setId(id);
        category.setTitle(title);
        category.setItems(List.of(items));
        return category;
    }

    private static GardenProfile.UsesItemDto usesItem(String name, String spec) {
        var item = new GardenProfile.UsesItemDto();
        item.setName(name);
        item.setSpec(spec);
        return item;
    }

    private static GardenProfile.TimelineEventDto timeline(String year, String title, String description) {
        var event = new GardenProfile.TimelineEventDto();
        event.setYear(year);
        event.setTitle(title);
        event.setDescription(description);
        return event;
    }

    private static GardenProfile.FriendLinkDto friend(String name, String url, String bio) {
        var link = new GardenProfile.FriendLinkDto();
        link.setName(name);
        link.setUrl(url);
        link.setBio(bio);
        return link;
    }
}
