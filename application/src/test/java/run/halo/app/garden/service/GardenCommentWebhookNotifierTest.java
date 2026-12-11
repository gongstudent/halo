package run.halo.app.garden.service;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.event.post.CommentCreatedEvent;
import run.halo.app.extension.Metadata;
import run.halo.app.garden.extension.GardenProfile;

class GardenCommentWebhookNotifierTest {

    @Test
    void shouldIgnorePrivateWebhookTargetsWithoutThrowing() {
        var gardenService = mock(GardenService.class);
        var profile = new GardenProfile();
        profile.setMetadata(new Metadata());
        var spec = new GardenProfile.Spec();
        spec.setCommentWebhookUrl("http://127.0.0.1/hook");
        profile.setSpec(spec);
        when(gardenService.getProfileResource()).thenReturn(Mono.just(profile));
        var comment = new Comment();
        comment.setSpec(new Comment.CommentSpec());
        comment.getSpec().setRaw("Hello");

        new GardenCommentWebhookNotifier(gardenService, new OutboundUrlGuard())
                .onCommentCreated(new CommentCreatedEvent(this, comment));

        verify(gardenService, org.mockito.Mockito.timeout(1000)).getProfileResource();
    }

    @Test
    void shouldNotContactWebhookWhenProfileHasNoUrl() {
        var gardenService = mock(GardenService.class);
        var profile = new GardenProfile();
        profile.setSpec(new GardenProfile.Spec());
        when(gardenService.getProfileResource()).thenReturn(Mono.just(profile));
        var comment = new Comment();
        comment.setSpec(new Comment.CommentSpec());
        var guard = mock(OutboundUrlGuard.class);
        var notifier = new GardenCommentWebhookNotifier(gardenService, guard);

        notifier.onCommentCreated(new CommentCreatedEvent(this, comment));

        verify(gardenService, org.mockito.Mockito.timeout(1000)).getProfileResource();
        verifyNoInteractions(guard);
    }
}
