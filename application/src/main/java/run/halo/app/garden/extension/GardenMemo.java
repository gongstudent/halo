package run.halo.app.garden.extension;

import java.time.Instant;
import java.util.List;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.ToString;
import run.halo.app.extension.AbstractExtension;
import run.halo.app.extension.GVK;

@Data
@ToString(callSuper = true)
@EqualsAndHashCode(callSuper = true)
@GVK(
        group = "garden.halo.run",
        version = "v1alpha1",
        kind = "GardenMemo",
        plural = "gardenmemos",
        singular = "gardenmemo")
public class GardenMemo extends AbstractExtension {

    private Spec spec;

    @Data
    public static class Spec {
        private String displayId;
        private String content;
        private List<String> tags;
        private String device;
        private String location;
        private List<String> images;
        private Instant publishedAt;
        private int thumbsUp;
        private int idea;
        private int fire;
    }
}
