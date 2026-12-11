package run.halo.app.core.endpoint.console;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Deduplicates visits per article from the same IP address or visitor cookie within a rolling time window.
 *
 * <p>A visit is considered a duplicate when either the normalized IP key or the normalized cookie key for the same
 * article was already seen inside the window. Keys are always scoped to the article, so visiting one article never
 * suppresses counting for another.
 *
 * @author halo
 * @since 2.22.0
 */
@Component
public class VisitDeduplicationService {

    private static final Duration DEFAULT_TTL = Duration.ofHours(24);
    private static final long DEFAULT_MAX_SIZE = 200_000L;

    private final Cache<String, Boolean> cache;

    /** Default constructor using the system ticker. */
    @Autowired
    public VisitDeduplicationService() {
        this(Ticker.systemTicker(), DEFAULT_TTL, DEFAULT_MAX_SIZE);
    }

    /**
     * Constructor for deterministic testing.
     *
     * @param ticker the ticker used by the cache
     * @param ttl the deduplication window
     * @param maxSize the maximum number of cached keys
     */
    VisitDeduplicationService(Ticker ticker, Duration ttl, long maxSize) {
        this.cache = Caffeine.newBuilder()
                .expireAfterWrite(ttl)
                .maximumSize(maxSize)
                .ticker(ticker)
                .build();
    }

    /**
     * Attempts to acquire a visit for the given article from the given IP and visitor cookie.
     *
     * <p>The check-and-insert is synchronized so concurrent duplicate requests cannot both be counted.
     *
     * @param group the API group
     * @param plural the plural resource name
     * @param name the resource name
     * @param ip the client IP address, may be null/blank/"unknown"
     * @param visitorCookie the visitor cookie value, may be null/blank/invalid length
     * @return {@code true} if the visit should be counted, {@code false} if it is a duplicate
     */
    public synchronized boolean tryAcquire(String group, String plural, String name, String ip, String visitorCookie) {
        if (StringUtils.isBlank(plural) || StringUtils.isBlank(name)) {
            return false;
        }
        var subjectKey = normalizePart(group) + ":" + normalizePart(plural) + ":" + normalizePart(name);
        var ipKey = normalizeIp(subjectKey, ip);
        var cookieKey = normalizeCookie(subjectKey, visitorCookie);

        var ipSeen = ipKey != null && cache.getIfPresent(ipKey) != null;
        var cookieSeen = cookieKey != null && cache.getIfPresent(cookieKey) != null;
        if (ipSeen || cookieSeen) {
            // Record any newly supplied key so IP/cookie bindings remain consistent.
            if (ipKey != null && !ipSeen) {
                cache.put(ipKey, Boolean.TRUE);
            }
            if (cookieKey != null && !cookieSeen) {
                cache.put(cookieKey, Boolean.TRUE);
            }
            return false;
        }
        if (ipKey != null) {
            cache.put(ipKey, Boolean.TRUE);
        }
        if (cookieKey != null) {
            cache.put(cookieKey, Boolean.TRUE);
        }
        return true;
    }

    private static String normalizeIp(String subjectKey, String ip) {
        if (StringUtils.isBlank(ip) || "unknown".equalsIgnoreCase(ip.trim())) {
            return null;
        }
        return subjectKey + "|ip|" + ip.trim();
    }

    private static String normalizeCookie(String subjectKey, String visitorCookie) {
        if (StringUtils.isBlank(visitorCookie)) {
            return null;
        }
        var trimmed = visitorCookie.trim();
        if (trimmed.length() < 8 || trimmed.length() > 128) {
            return null;
        }
        return subjectKey + "|ck|" + trimmed;
    }

    private static String normalizePart(String part) {
        return StringUtils.defaultString(part).trim();
    }
}
