import BasicLayout from "@console/layouts/BasicLayout.vue";
import { IconBookRead, IconToolsFill } from "@halo-dev/components";
import { definePlugin } from "@halo-dev/ui-shared";
import { markRaw } from "vue";
import IconMessage from "~icons/ri/message-3-line";

export default definePlugin({
  routes: [
    {
      path: "/garden",
      name: "GardenRoot",
      component: BasicLayout,
      redirect: "/garden/memos",
      meta: {
        title: /* @x18n-key */ "core.garden.title",
        searchable: false,
        permissions: ["*"],
      },
      children: [
        {
          path: "memos",
          name: "GardenMemos",
          component: () => import("./MemosManage.vue"),
          meta: {
            title: /* @x18n-key */ "core.garden.memos.title",
            searchable: true,
            permissions: ["*"],
            menu: {
              name: /* @x18n-key */ "core.garden.memos.title",
              group: "garden",
              icon: markRaw(IconMessage),
              priority: 1,
            },
          },
        },
        {
          path: "bookmarks",
          name: "GardenBookmarks",
          component: () => import("./BookmarksManage.vue"),
          meta: {
            title: /* @x18n-key */ "core.garden.bookmarks.title",
            searchable: true,
            permissions: ["*"],
            menu: {
              name: /* @x18n-key */ "core.garden.bookmarks.title",
              group: "garden",
              icon: markRaw(IconBookRead),
              priority: 2,
            },
          },
        },
        {
          path: "profile",
          name: "GardenProfile",
          component: () => import("./GardenProfileManage.vue"),
          meta: {
            title: /* @x18n-key */ "core.garden.profile.title",
            searchable: true,
            permissions: ["*"],
            menu: {
              name: /* @x18n-key */ "core.garden.profile.title",
              group: "garden",
              icon: markRaw(IconToolsFill),
              priority: 3,
            },
          },
        },
      ],
    },
  ],
});
