package run.halo.app.garden.service;

import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.util.StringUtils;
import run.halo.app.event.post.CommentCreatedEvent;
import run.halo.app.event.post.ReplyCreatedEvent;
import run.halo.app.extension.ExtensionUtil;

/** Sends best-effort webhook notifications for newly created comments and replies. */
@Slf4j
@Component
public class GardenCommentWebhookNotifier {

    private static final Duration RESPONSE_TIMEOUT = Duration.ofSeconds(5);
    private static final int MAX_RESPONSE_BYTES = 64 * 1024;
    private static final int MAX_TEXT_LENGTH = 500;

    private final GardenService gardenService;
    private final OutboundUrlGuard outboundUrlGuard;

    public GardenCommentWebhookNotifier(GardenService gardenService, OutboundUrlGuard outboundUrlGuard) {
        this.gardenService = gardenService;
        this.outboundUrlGuard = outboundUrlGuard;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Async
    public void onCommentCreated(CommentCreatedEvent event) {
        var comment = event.getComment();
        if (comment == null
                || comment.getSpec() == null
                || (comment.getMetadata() != null && ExtensionUtil.isDeleted(comment))) {
            return;
        }
        if (Boolean.TRUE.equals(comment.getSpec().getHidden())) {
            return;
        }
        notifyWebhook("New comment", comment.getSpec().getRaw());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Async
    public void onReplyCreated(ReplyCreatedEvent event) {
        var reply = event.getReply();
        if (reply == null
                || reply.getSpec() == null
                || (reply.getMetadata() != null && ExtensionUtil.isDeleted(reply))) {
            return;
        }
        if (Boolean.TRUE.equals(reply.getSpec().getHidden())
                || Boolean.FALSE.equals(reply.getSpec().getApproved())) {
            return;
        }
        var text = "New reply";
        if (StringUtils.hasText(reply.getSpec().getCommentName())) {
            text += " on comment " + reply.getSpec().getCommentName();
        }
        notifyWebhook(text, reply.getSpec().getRaw());
    }

    private void notifyWebhook(String title, String raw) {
        reactor.core.publisher.Mono.defer(gardenService::getProfileResource)
                .map(profile ->
                        profile.getSpec() == null ? null : profile.getSpec().getCommentWebhookUrl())
                .filter(StringUtils::hasText)
                .flatMap(webhookUrl -> sendPayload(webhookUrl, title, raw))
                .subscribe(
                        ignored -> {},
                        error -> log.warn(
                                "Garden comment webhook notification failed: {}",
                                error.getClass().getSimpleName()));
    }

    private reactor.core.publisher.Mono<Void> sendPayload(String webhookUrl, String title, String raw) {
        return reactor.core.publisher.Mono.defer(() -> {
                    var uri = URI.create(webhookUrl.trim());
                    return outboundUrlGuard.validateAndResolve(uri).flatMap(target -> {
                        var webClient = outboundUrlGuard.pinnedWebClient(
                                target.addresses().getFirst(), RESPONSE_TIMEOUT, MAX_RESPONSE_BYTES);
                        return webClient
                                .post()
                                .uri(target.uri())
                                .contentType(MediaType.APPLICATION_JSON)
                                .bodyValue(payload(title, raw))
                                .retrieve()
                                .toBodilessEntity()
                                .then();
                    });
                })
                .onErrorResume(error -> {
                    log.warn(
                            "Garden comment webhook notification failed: {}",
                            error.getClass().getSimpleName());
                    return reactor.core.publisher.Mono.empty();
                });
    }

    private Map<String, Object> payload(String title, String raw) {
        var text = title;
        if (StringUtils.hasText(raw)) {
            var trimmed = raw.trim();
            if (trimmed.length() > MAX_TEXT_LENGTH) {
                trimmed = trimmed.substring(0, MAX_TEXT_LENGTH) + "...";
            }
            text += ": " + trimmed;
        }
        Map<String, Object> content = new LinkedHashMap<>();
        content.put("text", text);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("msg_type", "text");
        payload.put("content", content);
        payload.put("text", text);
        return payload;
    }
}
