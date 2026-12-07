import BasicLayout from "@console/layouts/BasicLayout.vue";
import { IconUserSettings } from "@halo-dev/components";
import { definePlugin } from "@halo-dev/ui-shared";
import { markRaw } from "vue";

export default definePlugin({
  routes: [
    {
      path: "/profile",
      name: "ProfileRoot",
      component: BasicLayout,
      meta: {
        title: "core.profile.title",
        searchable: true,
        menu: {
          name: /* @x18n-key */ "core.sidebar.menu.items.profile",
          group: "system",
          icon: markRaw(IconUserSettings),
          priority: 1,
          mobile: true,
        },
      },
      children: [
        {
          path: "",
          name: "Profile",
          component: () => import("./UserDetail.vue"),
          meta: {
            title: /* @x18n-key */ "core.profile.title",
          },
        },
      ],
    },
  ],
});
