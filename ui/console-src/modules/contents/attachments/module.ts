import BasicLayout from "@console/layouts/BasicLayout.vue";
import { IconFolder } from "@halo-dev/components";
import { definePlugin } from "@halo-dev/ui-shared";
import { defineAsyncComponent, markRaw } from "vue";

declare module "vue" {
  interface GlobalComponents {
    AttachmentSelectorModal: (typeof import("@console/modules/contents/attachments/components/AttachmentSelectorModal.vue"))["default"];
  }
}

export default definePlugin({
  components: {
    AttachmentSelectorModal: defineAsyncComponent({
      loader: () =>
        import("@console/modules/contents/attachments/components/AttachmentSelectorModal.vue"),
    }),
  },
  routes: [
    {
      path: "/attachments",
      name: "AttachmentsRoot",
      component: BasicLayout,
      meta: {
        title: "core.attachment.title",
        searchable: true,
        permissions: ["system:attachments:view"],
        menu: {
          name: /* @x18n-key */ "core.sidebar.menu.items.attachments",
          group: "content",
          icon: markRaw(IconFolder),
          priority: 3,
          mobile: true,
        },
      },
      children: [
        {
          path: "",
          name: "Attachments",
          component: () => import("./AttachmentList.vue"),
        },
      ],
    },
  ],
});
