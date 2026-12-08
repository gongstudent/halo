package run.halo.app.garden.extension;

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
        kind = "GardenBookmark",
        plural = "gardenbookmarks",
        singular = "gardenbookmark")
public class GardenBookmark extends AbstractExtension {

    private Spec spec;

    @Data
    public static class Spec {
        private String groupId;
        private String groupTitle;
        private String groupDescription;
        private int groupOrder;
        private String name;
        private String url;
        private String comment;
        private List<String> tags;
        private String faviconUrl;
        private int order;
    }
}
