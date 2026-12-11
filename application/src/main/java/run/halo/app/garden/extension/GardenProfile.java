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
        kind = "GardenProfile",
        plural = "gardenprofiles",
        singular = "gardenprofile")
public class GardenProfile extends AbstractExtension {

    public static final String DEFAULT_NAME = "default";

    private Spec spec;

    @Data
    public static class Spec {
        private String authorName;
        private String bio;
        private String tagline;
        private String statusText;
        private String location;
        private String avatar;
        private String githubUrl;
        private String email;
        private String siteStartDate;
        private Boolean enableLlmProxy;
        private String commentWebhookUrl;
        private List<ToolItemDto> tools;
        private List<NowItemDto> nowItems;
        private List<TechStackGroupDto> techStack;
        private List<UsesCategoryDto> uses;
        private List<TimelineEventDto> timeline;
        private List<FriendLinkDto> friendLinks;
    }

    @Data
    public static class ToolItemDto {
        private String id;
        private String name;
        private String description;
        private String category;
        private String iconName;
        private String interactiveId;
        private String badge;
    }

    @Data
    public static class NowItemDto {
        private String label;
        private String title;
        private String status;
        private int progress;
    }

    @Data
    public static class TechStackGroupDto {
        private String title;
        private List<TechStackItemDto> items;
    }

    @Data
    public static class TechStackItemDto {
        private String name;
        private String note;
    }

    @Data
    public static class UsesCategoryDto {
        private String id;
        private String title;
        private List<UsesItemDto> items;
    }

    @Data
    public static class UsesItemDto {
        private String name;
        private String spec;
    }

    @Data
    public static class TimelineEventDto {
        private String year;
        private String title;
        private String description;
    }

    @Data
    public static class FriendLinkDto {
        private String name;
        private String url;
        private String bio;
    }
}
