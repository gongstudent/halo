package run.halo.app.core.endpoint.console;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Tests for {@link VoteDeduplicationService}. */
class VoteDeduplicationServiceTest {

    FakeTicker ticker;
    VoteDeduplicationService service;

    @BeforeEach
    void setUp() {
        ticker = new FakeTicker();
        service = new VoteDeduplicationService(ticker, Duration.ofDays(365), 1_000_000L);
    }

    @Test
    void shouldAllowFirstUpvoteAndDeduplicateRepeatByIp() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
        assertFalse(service.tryVote("group", "posts", "a", "1.2.3.4", null, 1));
    }

    @Test
    void shouldDeduplicateUpvoteByCookieFromDifferentIp() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
        assertFalse(service.tryVote("group", "posts", "a", "5.6.7.8", "visitor-cookie", 1));
    }

    @Test
    void shouldAllowCancelAfterUpvoteThenRejectRepeatedCancel() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", -1));
        assertFalse(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", -1));
    }

    @Test
    void shouldAllowCancelWhenStateUnknown() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", null, -1));
    }

    @Test
    void shouldAllowUpvoteAgainAfterCancel() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", -1));
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
    }

    @Test
    void shouldTrackVotesPerSubjectIndependently() {
        assertTrue(service.tryVote("group", "posts", "a", "1.2.3.4", "visitor-cookie", 1));
        assertTrue(service.tryVote("group", "posts", "b", "1.2.3.4", "visitor-cookie", 1));
    }

    @Test
    void shouldRejectBlankPluralOrName() {
        assertFalse(service.tryVote("group", "", "a", "1.2.3.4", "visitor-cookie", 1));
        assertFalse(service.tryVote("group", "posts", " ", "1.2.3.4", "visitor-cookie", 1));
    }

    @Test
    void shouldIgnoreUnknownIpAndInvalidCookie() {
        assertTrue(service.tryVote("group", "posts", "a", "UNKNOWN", "", 1));
        assertTrue(service.tryVote("group", "posts", "a", null, "short", 1));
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
