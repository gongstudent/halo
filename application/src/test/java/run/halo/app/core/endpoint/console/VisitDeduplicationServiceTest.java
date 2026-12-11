package run.halo.app.core.endpoint.console;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Tests for {@link VisitDeduplicationService}. */
class VisitDeduplicationServiceTest {

    FakeTicker ticker;
    VisitDeduplicationService service;

    @BeforeEach
    void setUp() {
        ticker = new FakeTicker();
        service = new VisitDeduplicationService(ticker, Duration.ofHours(24), 200_000L);
    }

    @Test
    void shouldCountFirstVisitAndDeduplicateByIp() {
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
        assertFalse(service.tryAcquire("group", "posts", "a", "1.2.3.4", null));
    }

    @Test
    void shouldDeduplicateByCookieFromDifferentIp() {
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
        assertFalse(service.tryAcquire("group", "posts", "a", "5.6.7.8", "visitor-cookie"));
    }

    @Test
    void shouldCountDifferentArticleFromSameIpAndCookie() {
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
        assertTrue(service.tryAcquire("group", "posts", "b", "1.2.3.4", "visitor-cookie"));
    }

    @Test
    void shouldAllowAgainAfterTtlExpiry() {
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
        ticker.advance(Duration.ofHours(23));
        assertFalse(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
        ticker.advance(Duration.ofHours(1).plusNanos(1));
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", "visitor-cookie"));
    }

    @Test
    void shouldRecordNewCookieWhenIpAlreadySeen() {
        assertTrue(service.tryAcquire("group", "posts", "a", "1.2.3.4", null));
        assertFalse(service.tryAcquire("group", "posts", "a", "1.2.3.4", "another-cookie"));
        // The newly supplied cookie is now bound.
        assertFalse(service.tryAcquire("group", "posts", "a", "5.6.7.8", "another-cookie"));
    }

    @Test
    void shouldRejectBlankPluralOrName() {
        assertFalse(service.tryAcquire("group", "", "a", "1.2.3.4", "visitor-cookie"));
        assertFalse(service.tryAcquire("group", "posts", " ", "1.2.3.4", "visitor-cookie"));
    }

    @Test
    void shouldIgnoreUnknownIpAndInvalidCookie() {
        assertTrue(service.tryAcquire("group", "posts", "a", "UNKNOWN", ""));
        assertTrue(service.tryAcquire("group", "posts", "a", null, "short"));
        assertTrue(service.tryAcquire("group", "posts", "a", "unknown", "toolongcookie".repeat(10)));
    }

    static class FakeTicker implements Ticker {

        private final AtomicLong nanos = new AtomicLong();

        @Override
        public long read() {
            return nanos.get();
        }

        void advance(Duration duration) {
            nanos.addAndGet(duration.toNanos());
        }
    }
}
