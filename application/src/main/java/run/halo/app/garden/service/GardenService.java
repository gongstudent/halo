package run.halo.app.garden.service;

import static java.util.Comparator.comparing;
import static java.util.Comparator.naturalOrder;
import static java.util.Comparator.nullsLast;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.garden.endpoint.GardenDto.BookmarkDto;
import run.halo.app.garden.endpoint.GardenDto.BookmarkGroupDto;
import run.halo.app.garden.endpoint.GardenDto.MemoDto;
import run.halo.app.garden.endpoint.GardenDto.ReactionDto;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;
import run.halo.app.garden.extension.GardenProfile;

@Service
public class GardenService {

    public static final String EMOJI_THUMBS_UP = "👍";
    public static final String EMOJI_IDEA = "💡";
    public static final String EMOJI_FIRE = "🔥";

    private static final DateTimeFormatter MEMO_TIME_FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.systemDefault());
    private static final Duration CACHE_TTL = Duration.ofMinutes(5);
    private static final long CACHE_MAX_SIZE = 100;
    private static final long REACTION_VISITOR_MAX_SIZE = 10_000;

    private final ReactiveExtensionClient client;
    private final Cache<String, List<MemoDto>> memosCache = Caffeine.newBuilder()
            .expireAfterWrite(CACHE_TTL)
            .maximumSize(CACHE_MAX_SIZE)
            .build();
    private final Cache<String, List<BookmarkGroupDto>> bookmarkGroupsCache = Caffeine.newBuilder()
            .expireAfterWrite(CACHE_TTL)
            .maximumSize(CACHE_MAX_SIZE)
            .build();
    private final Cache<String, GardenProfile.Spec> profileCache = Caffeine.newBuilder()
            .expireAfterWrite(CACHE_TTL)
            .maximumSize(CACHE_MAX_SIZE)
            .build();
    private final Cache<String, Integer> reactionVisitors = Caffeine.newBuilder()
            .expireAfterWrite(CACHE_TTL)
            .maximumSize(REACTION_VISITOR_MAX_SIZE)
            .build();
    private final Cache<String, String> reactionLocks = Caffeine.newBuilder()
            .expireAfterAccess(Duration.ofSeconds(30))
            .maximumSize(REACTION_VISITOR_MAX_SIZE)
            .build();

    public GardenService(ReactiveExtensionClient client) {
        this.client = client;
    }

    public Flux<MemoDto> listMemos() {
        return cacheList(
                        "all",
                        memosCache,
                        () -> client.listAll(GardenMemo.class, new ListOptions(), Sort.unsorted())
                                .sort(Comparator.comparing(GardenService::publishedAtOf, nullsLast(naturalOrder()))
                                        .reversed())
                                .map(this::toMemoDto)
                                .collectList())
                .flatMapMany(Flux::fromIterable);
    }

    public Flux<GardenMemo> listMemoResources() {
        return client.listAll(GardenMemo.class, new ListOptions(), Sort.unsorted())
                .sort(Comparator.comparing(GardenService::publishedAtOf, nullsLast(naturalOrder()))
                        .reversed());
    }

    public Mono<MemoDto> addReaction(String name, String emoji) {
        return addReaction(name, emoji, 1);
    }

    public Mono<MemoDto> addReaction(String name, String emoji, Integer delta, String visitorKey) {
        var resolvedDelta = delta == null ? 1 : delta;
        if (!StringUtils.hasText(emoji)) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Emoji is required."));
        }
        if (resolvedDelta != 1 && resolvedDelta != -1) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reaction delta must be 1 or -1."));
        }
        if (!StringUtils.hasText(visitorKey)) {
            return addReaction(name, emoji, resolvedDelta);
        }
        var key = name + "|" + emoji + "|" + visitorKey;
        synchronized (reactionLocks.get(key, ignored -> key)) {
            var allowed = new boolean[1];
            reactionVisitors.asMap().compute(key, (ignored, previous) -> {
                if (resolvedDelta == 1) {
                    allowed[0] = previous == null || previous == -1;
                    return allowed[0] ? 1 : previous;
                }
                allowed[0] = previous == null || previous == 1;
                return allowed[0] ? -1 : previous;
            });
            if (!allowed[0]) {
                return client.fetch(GardenMemo.class, name)
                        .switchIfEmpty(Mono.error(() ->
                                new ResponseStatusException(HttpStatus.NOT_FOUND, "Garden memo not found: " + name)))
                        .map(this::toMemoDto);
            }
            return addReaction(name, emoji, resolvedDelta).onErrorResume(error -> {
                reactionVisitors.invalidate(key);
                return Mono.error(error);
            });
        }
    }

    public Mono<MemoDto> addReaction(String name, String emoji, Integer delta) {
        if (!StringUtils.hasText(emoji)) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Emoji is required."));
        }
        var resolvedDelta = delta == null ? 1 : delta;
        if (resolvedDelta != 1 && resolvedDelta != -1) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reaction delta must be 1 or -1."));
        }
        return client.fetch(GardenMemo.class, name)
                .switchIfEmpty(Mono.error(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Garden memo not found: " + name)))
                .flatMap(memo -> {
                    var spec = ensureMemoSpec(memo);
                    switch (emoji) {
                        case EMOJI_THUMBS_UP -> spec.setThumbsUp(Math.max(0, spec.getThumbsUp() + resolvedDelta));
                        case EMOJI_IDEA -> spec.setIdea(Math.max(0, spec.getIdea() + resolvedDelta));
                        case EMOJI_FIRE -> spec.setFire(Math.max(0, spec.getFire() + resolvedDelta));
                        default -> {
                            return Mono.error(new ResponseStatusException(
                                    HttpStatus.BAD_REQUEST, "Unsupported reaction emoji: " + emoji));
                        }
                    }
                    return client.update(memo).doOnNext(updated -> memosCache.invalidateAll());
                })
                .retryWhen(Retry.backoff(3, java.time.Duration.ofMillis(50))
                        .filter(OptimisticLockingFailureException.class::isInstance))
                .map(this::toMemoDto);
    }

    public Flux<BookmarkGroupDto> listBookmarkGroups() {
        return cacheList(
                        "all",
                        bookmarkGroupsCache,
                        () -> client.listAll(GardenBookmark.class, new ListOptions(), Sort.unsorted())
                                .collectList()
                                .map(this::groupBookmarks)
                                .map(List::copyOf))
                .flatMapMany(Flux::fromIterable);
    }

    public Flux<GardenBookmark> listBookmarkResources() {
        return client.listAll(GardenBookmark.class, new ListOptions(), Sort.unsorted())
                .sort(Comparator.comparing(GardenService::bookmarkGroupOrder)
                        .thenComparing(GardenService::bookmarkItemOrder)
                        .thenComparing(bookmark -> bookmark.getMetadata().getName()));
    }

    public Mono<GardenProfile.Spec> getProfile() {
        return cacheValue(
                GardenProfile.DEFAULT_NAME,
                profileCache,
                () -> client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)
                        .map(profile -> Optional.ofNullable(profile.getSpec()).orElseGet(GardenProfile.Spec::new))
                        .defaultIfEmpty(new GardenProfile.Spec()));
    }

    public Mono<GardenProfile> getProfileResource() {
        return client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME);
    }

    public Mono<GardenProfile> saveProfile(GardenProfile profile) {
        profileCache.invalidateAll();
        if (profile.getMetadata() == null) {
            profile.setMetadata(new Metadata());
        }
        profile.getMetadata().setName(GardenProfile.DEFAULT_NAME);
        profile.getMetadata().setGenerateName(null);
        if (profile.getSpec() == null) {
            profile.setSpec(new GardenProfile.Spec());
        }
        if (profile.getSpec().getEnableLlmProxy() == null) {
            profile.getSpec().setEnableLlmProxy(true);
        }
        return client.fetch(GardenProfile.class, GardenProfile.DEFAULT_NAME)
                .flatMap(existing -> {
                    profile.getMetadata().setVersion(existing.getMetadata().getVersion());
                    return client.update(profile).doOnNext(updated -> profileCache.invalidateAll());
                })
                .switchIfEmpty(Mono.defer(() -> client.create(profile)
                        .onErrorResume(
                                DataIntegrityViolationException.class,
                                error -> client.get(GardenProfile.class, GardenProfile.DEFAULT_NAME)
                                        .flatMap(existing -> {
                                            profile.getMetadata()
                                                    .setVersion(existing.getMetadata()
                                                            .getVersion());
                                            return client.update(profile);
                                        }))))
                .doOnNext(updated -> profileCache.invalidateAll());
    }

    public Mono<GardenMemo> createMemo(GardenMemo memo) {
        prepareMemoForCreate(memo);
        return client.create(memo).doOnNext(created -> memosCache.invalidateAll());
    }

    public Mono<GardenMemo> updateMemo(String name, GardenMemo memo) {
        return client.fetch(GardenMemo.class, name)
                .switchIfEmpty(Mono.error(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Garden memo not found: " + name)))
                .flatMap(existing -> {
                    if (memo.getMetadata() == null) {
                        memo.setMetadata(new Metadata());
                    }
                    memo.getMetadata().setName(name);
                    memo.getMetadata().setGenerateName(existing.getMetadata().getGenerateName());
                    memo.getMetadata().setVersion(existing.getMetadata().getVersion());
                    var spec = ensureMemoSpec(memo);
                    if (spec.getPublishedAt() == null) {
                        spec.setPublishedAt(Optional.ofNullable(existing.getSpec())
                                .map(GardenMemo.Spec::getPublishedAt)
                                .orElseGet(Instant::now));
                    }
                    return client.update(memo);
                })
                .doOnNext(updated -> memosCache.invalidateAll());
    }

    public Mono<GardenMemo> deleteMemo(String name) {
        return client.get(GardenMemo.class, name)
                .flatMap(client::delete)
                .doOnNext(deleted -> memosCache.invalidateAll());
    }

    public Mono<GardenBookmark> createBookmark(GardenBookmark bookmark) {
        prepareBookmarkForCreate(bookmark);
        return client.create(bookmark).doOnNext(created -> bookmarkGroupsCache.invalidateAll());
    }

    public Mono<GardenBookmark> updateBookmark(String name, GardenBookmark bookmark) {
        return client.fetch(GardenBookmark.class, name)
                .switchIfEmpty(Mono.error(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Garden bookmark not found: " + name)))
                .flatMap(existing -> {
                    if (bookmark.getMetadata() == null) {
                        bookmark.setMetadata(new Metadata());
                    }
                    bookmark.getMetadata().setName(name);
                    bookmark.getMetadata()
                            .setGenerateName(existing.getMetadata().getGenerateName());
                    bookmark.getMetadata().setVersion(existing.getMetadata().getVersion());
                    return client.update(bookmark);
                })
                .doOnNext(updated -> bookmarkGroupsCache.invalidateAll());
    }

    public Mono<GardenBookmark> deleteBookmark(String name) {
        return client.get(GardenBookmark.class, name)
                .flatMap(client::delete)
                .doOnNext(deleted -> bookmarkGroupsCache.invalidateAll());
    }

    private void prepareMemoForCreate(GardenMemo memo) {
        if (memo.getMetadata() == null) {
            memo.setMetadata(new Metadata());
        }
        if (StringUtils.hasText(memo.getMetadata().getName())) {
            memo.getMetadata().setName(memo.getMetadata().getName().trim());
            memo.getMetadata().setGenerateName(null);
        } else if (!StringUtils.hasText(memo.getMetadata().getGenerateName())) {
            memo.getMetadata().setGenerateName("garden-memo-");
        }
        var spec = ensureMemoSpec(memo);
        if (spec.getPublishedAt() == null) {
            spec.setPublishedAt(Instant.now());
        }
    }

    private void prepareBookmarkForCreate(GardenBookmark bookmark) {
        if (bookmark.getMetadata() == null) {
            bookmark.setMetadata(new Metadata());
        }
        if (!StringUtils.hasText(bookmark.getMetadata().getName())
                && !StringUtils.hasText(bookmark.getMetadata().getGenerateName())) {
            bookmark.getMetadata().setGenerateName("garden-bookmark-");
        }
        if (bookmark.getSpec() == null) {
            bookmark.setSpec(new GardenBookmark.Spec());
        }
    }

    private GardenMemo.Spec ensureMemoSpec(GardenMemo memo) {
        if (memo.getSpec() == null) {
            memo.setSpec(new GardenMemo.Spec());
        }
        var spec = memo.getSpec();
        if (spec.getTags() == null) {
            spec.setTags(List.of());
        }
        if (spec.getImages() == null) {
            spec.setImages(List.of());
        }
        spec.setDisplayId(
                StringUtils.hasText(spec.getDisplayId()) ? spec.getDisplayId().trim() : null);
        spec.setThumbsUp(Math.max(0, spec.getThumbsUp()));
        spec.setIdea(Math.max(0, spec.getIdea()));
        spec.setFire(Math.max(0, spec.getFire()));
        return spec;
    }

    private MemoDto toMemoDto(GardenMemo memo) {
        var spec = Optional.ofNullable(memo.getSpec()).orElseGet(GardenMemo.Spec::new);
        var dto = new MemoDto();
        dto.setId(memo.getMetadata().getName());
        dto.setDisplayId(
                StringUtils.hasText(spec.getDisplayId()) ? spec.getDisplayId().trim() : null);
        dto.setContent(spec.getContent());
        dto.setTags(nullSafeList(spec.getTags()));
        dto.setCreatedAt(formatMemoTime(publishedAtOf(memo)));
        dto.setDevice(spec.getDevice());
        dto.setLocation(spec.getLocation());
        dto.setImages(nullSafeList(spec.getImages()));
        dto.setReactions(List.of(
                new ReactionDto(EMOJI_THUMBS_UP, spec.getThumbsUp()),
                new ReactionDto(EMOJI_IDEA, spec.getIdea()),
                new ReactionDto(EMOJI_FIRE, spec.getFire())));
        return dto;
    }

    private List<BookmarkGroupDto> groupBookmarks(List<GardenBookmark> bookmarks) {
        var groups = new LinkedHashMap<String, List<GardenBookmark>>();
        bookmarks.stream()
                .sorted(Comparator.comparing((GardenBookmark bookmark) -> bookmarkGroupOrder(bookmark))
                        .thenComparing(bookmark -> bookmarkItemOrder(bookmark))
                        .thenComparing(bookmark -> bookmark.getMetadata().getName()))
                .forEach(bookmark -> groups.computeIfAbsent(bookmarkGroupId(bookmark), key -> new ArrayList<>())
                        .add(bookmark));

        return groups.entrySet().stream()
                .map(entry -> {
                    var first = entry.getValue().getFirst();
                    var group = new BookmarkGroupDto();
                    group.setId(entry.getKey());
                    group.setTitle(first.getSpec().getGroupTitle());
                    group.setDescription(first.getSpec().getGroupDescription());
                    group.setItems(entry.getValue().stream()
                            .sorted(comparing(GardenService::bookmarkItemOrder)
                                    .thenComparing(
                                            bookmark -> bookmark.getMetadata().getName()))
                            .map(this::toBookmarkDto)
                            .toList());
                    return group;
                })
                .toList();
    }

    private BookmarkDto toBookmarkDto(GardenBookmark bookmark) {
        var spec = Optional.ofNullable(bookmark.getSpec()).orElseGet(GardenBookmark.Spec::new);
        var dto = new BookmarkDto();
        dto.setId(bookmark.getMetadata().getName());
        dto.setName(spec.getName());
        dto.setUrl(spec.getUrl());
        dto.setComment(spec.getComment());
        dto.setTags(nullSafeList(spec.getTags()));
        dto.setFaviconUrl(spec.getFaviconUrl());
        return dto;
    }

    private static Instant publishedAtOf(GardenMemo memo) {
        return Optional.ofNullable(memo.getSpec())
                .map(GardenMemo.Spec::getPublishedAt)
                .orElseGet(() -> memo.getMetadata().getCreationTimestamp());
    }

    private static String formatMemoTime(Instant instant) {
        return instant == null ? "" : MEMO_TIME_FORMATTER.format(instant);
    }

    private static String bookmarkGroupId(GardenBookmark bookmark) {
        return Optional.ofNullable(bookmark.getSpec())
                .map(GardenBookmark.Spec::getGroupId)
                .filter(StringUtils::hasText)
                .orElse("uncategorized");
    }

    private static int bookmarkGroupOrder(GardenBookmark bookmark) {
        return Optional.ofNullable(bookmark.getSpec())
                .map(GardenBookmark.Spec::getGroupOrder)
                .orElse(0);
    }

    private static int bookmarkItemOrder(GardenBookmark bookmark) {
        return Optional.ofNullable(bookmark.getSpec())
                .map(GardenBookmark.Spec::getOrder)
                .orElse(0);
    }

    private static <T> List<T> nullSafeList(List<T> items) {
        return items == null ? List.of() : List.copyOf(items);
    }

    private <T> Mono<List<T>> cacheList(String key, Cache<String, List<T>> cache, Supplier<Mono<List<T>>> producer) {
        var cached = cache.getIfPresent(key);
        if (cached != null) {
            return Mono.just(cached);
        }
        return Mono.defer(producer).map(List::copyOf).doOnNext(value -> cache.put(key, value));
    }

    private <T> Mono<T> cacheValue(String key, Cache<String, T> cache, Supplier<Mono<T>> producer) {
        var cached = cache.getIfPresent(key);
        if (cached != null) {
            return Mono.just(run.halo.app.infra.utils.JacksonUtils.deepCopy(cached));
        }
        return Mono.defer(producer).map(value -> {
            cache.put(key, run.halo.app.infra.utils.JacksonUtils.deepCopy(value));
            return value;
        });
    }
}
