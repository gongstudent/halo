package run.halo.app.event.post;

import lombok.Getter;

/**
 * Upvote event.
 *
 * @author guqing
 * @since 2.0.0
 */
@Getter
public class UpvotedEvent extends VotedEvent {
    private final int delta;

    public UpvotedEvent(Object source, String group, String name, String plural) {
        this(source, group, name, plural, 1);
    }

    public UpvotedEvent(Object source, String group, String name, String plural, int delta) {
        super(source, group, name, plural);
        this.delta = delta;
    }
}
