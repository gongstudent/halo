package run.halo.app.garden.endpoint;

import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import run.halo.app.garden.extension.GardenBookmark;
import run.halo.app.garden.extension.GardenMemo;

public final class GardenDto {

    private GardenDto() {}

    @Data
    public static class MemoDto {
        private String id;
        private String displayId;
        private String content;
        private List<String> tags;
        private String createdAt;
        private String device;
        private String location;
        private List<String> images;
        private List<ReactionDto> reactions;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReactionDto {
        private String emoji;
        private int count;
    }

    @Data
    public static class MemoListDto {
        private List<MemoDto> items;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReactionRequest {
        private String emoji;
        private Integer delta;

        public ReactionRequest(String emoji) {
            this.emoji = emoji;
        }
    }

    @Data
    public static class BookmarkGroupDto {
        private String id;
        private String title;
        private String description;
        private List<BookmarkDto> items;
    }

    @Data
    public static class BookmarkDto {
        private String id;
        private String name;
        private String url;
        private String comment;
        private List<String> tags;
        private String faviconUrl;
    }

    @Data
    public static class BookmarkListDto {
        private List<BookmarkGroupDto> groups;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MemoResourceListDto {
        private List<GardenMemo> items;
        private long total;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookmarkResourceListDto {
        private List<GardenBookmark> items;
        private long total;
    }
}
