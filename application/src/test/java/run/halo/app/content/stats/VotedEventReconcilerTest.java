package run.halo.app.content.stats;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import run.halo.app.core.extension.Counter;
import run.halo.app.event.post.DownvotedEvent;
import run.halo.app.event.post.UpvotedEvent;
import run.halo.app.extension.ExtensionClient;

/** Tests for {@link VotedEventReconciler}. */
@ExtendWith(MockitoExtension.class)
class VotedEventReconcilerTest {

    @Mock
    ExtensionClient client;

    VotedEventReconciler reconciler;

    @BeforeEach
    void setUp() {
        reconciler = new VotedEventReconciler(client);
    }

    @Test
    void shouldIncrementUpvoteForPositiveDelta() {
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.of(counter(3)));

        reconciler.reconcile(upvote(1));

        var updated = captureUpdated();
        assertThat(updated.getUpvote()).isEqualTo(4);
        verify(client, never()).create(any());
    }

    @Test
    void shouldDecrementUpvoteForNegativeDelta() {
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.of(counter(2)));

        reconciler.reconcile(upvote(-1));

        var updated = captureUpdated();
        assertThat(updated.getUpvote()).isEqualTo(1);
    }

    @Test
    void shouldClampUpvoteAtZeroWhenCancelOverflows() {
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.of(counter(0)));

        reconciler.reconcile(upvote(-1));

        var updated = captureUpdated();
        assertThat(updated.getUpvote()).isZero();
    }

    @Test
    void shouldCreateCounterWithClampedUpvoteWhenMissing() {
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.empty());

        reconciler.reconcile(upvote(-1));

        var created = captureCreated();
        assertThat(created.getUpvote()).isZero();
        verify(client, never()).update(any());
    }

    @Test
    void shouldCreateCounterWithUpvoteOneWhenMissingForPositiveDelta() {
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.empty());

        reconciler.reconcile(upvote(1));

        var created = captureCreated();
        assertThat(created.getUpvote()).isEqualTo(1);
    }

    @Test
    void shouldKeepDownvoteBehaviorUnchanged() {
        var existing = counter(3);
        existing.setDownvote(5);
        when(client.fetch(eq(Counter.class), anyString())).thenReturn(Optional.of(existing));

        reconciler.reconcile(new DownvotedEvent(this, "content.halo.run", "posts", "my-post"));

        var updated = captureUpdated();
        assertThat(updated.getDownvote()).isEqualTo(6);
        assertThat(updated.getUpvote()).isEqualTo(3);
    }

    private UpvotedEvent upvote(int delta) {
        return new UpvotedEvent(this, "content.halo.run", "my-post", "posts", delta);
    }

    private Counter captureUpdated() {
        var captor = ArgumentCaptor.forClass(Counter.class);
        verify(client).update(captor.capture());
        return captor.getValue();
    }

    private Counter captureCreated() {
        var captor = ArgumentCaptor.forClass(Counter.class);
        verify(client).create(captor.capture());
        return captor.getValue();
    }

    private static Counter counter(int upvote) {
        var counter = Counter.emptyCounter("counter");
        counter.setUpvote(upvote);
        return counter;
    }
}
