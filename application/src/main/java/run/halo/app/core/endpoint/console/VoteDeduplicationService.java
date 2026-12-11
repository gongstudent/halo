package run.halo.app.core.endpoint.console;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Deduplicates upvote toggles per subject from the same IP address or visitor cookie.
 *
 * <p>Each key stores the last known vote state for a visitor: {@link Boolean#TRUE} means the visitor upvoted,
 * {@link Boolean#FALSE} means the visitor explicitly canceled the upvote, and {@code null} (absent) means the visitor
 * has not voted yet. Keys are scoped to the subject (group, plural, name) and tracked independently for IP and cookie
 * so either signal can suppress a duplicate toggle.
 *
 * @author halo
 * @since 2.22.0
 */
@Component
public class VoteDeduplicationService {

    private static final Duration DEFAULT_TTL = Duration.ofDays(365);
    private static final long DEFAULT_MAX_SIZE = 1_000_000L;

    private final Cache<String, Boolean> cache;

    /** Default constructor using the system ticker. */
    @Autowired
    public VoteDeduplicationService() {
        this(Ticker.systemTicker(), DEFAULT_TTL, DEFAULT_MAX_SIZE);
    }

    /**
     * Constructor for deterministic testing.
     *
     * @param ticker the ticker used by the cache
     * @param ttl the deduplication window
     * @param maxSize the maximum number of cached keys
     */
    VoteDeduplicationService(Ticker ticker, Duration ttl, long maxSize) {
        this.cache = Caffeine.newBuilder()
                .expireAfterWrite(ttl)
                .maximumSize(maxSize)
                .ticker(ticker)
                .build();
    }

    /**
     * Applies a vote toggle for the given subject and visitor, deduplicating repeated toggles.
     *
     * <p>The check-and-insert is synchronized so concurrent duplicate requests cannot both be treated as changes.
     *
     * @param group the API group
     * @param plural the plural resource name
     * @param name the resource name
     * @param ip the client IP address, may be null/blank/"unknown"
     * @param visitorCookie the visitor cookie value, may be null/blank/invalid length
     * @param delta the requested vote delta, either {@code 1} or {@code -1}
     * @return {@code true} if the vote state changed and an event should be published, {@code false} otherwise
     */
    public synchronized boolean tryVote(
            String group, String plural, String name, String ip, String visitorCookie, int delta) {
        if (StringUtils.isBlank(plural) || StringUtils.isBlank(name)) {
            return false;
        }
        var subjectKey = normalizePart(group) + ":" + normalizePart(plural) + ":" + normalizePart(name);
        var ipKey = normalizeIp(subjectKey, ip);
        var cookieKey = normalizeCookie(subjectKey, visitorCookie);

        var ipState = ipKey == null ? null : cache.getIfPresent(ipKey);
        var cookieState = cookieKey == null ? null : cache.getIfPresent(cookieKey);

        if (delta == 1) {
            if (Boolean.TRUE.equals(ipState) || Boolean.TRUE.equals(cookieState)) {
                return false;
            }
            putState(ipKey, Boolean.TRUE);
            putState(cookieKey, Boolean.TRUE);
            return true;
        }
        if (delta == -1) {
            if (Boolean.FALSE.equals(ipState) || Boolean.FALSE.equals(cookieState)) {
                return false;
            }
            putState(ipKey, Boolean.FALSE);
            putState(cookieKey, Boolean.FALSE);
            return true;
        }
        return false;
    }

    private void putState(String key, Boolean state) {
        if (key != null) {
            cache.put(key, state);
        }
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
