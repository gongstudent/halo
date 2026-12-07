<script lang="ts" setup>
import { consoleApiClient } from "@halo-dev/api-client";
import {
  VButton,
  VDropdown,
  VDropdownItem,
  VLoading,
  VPageShell,
  VTabbar,
} from "@halo-dev/components";
import { stores, type UserTab } from "@halo-dev/ui-shared";
import { useQuery } from "@tanstack/vue-query";
import {
  computed,
  defineAsyncComponent,
  onMounted,
  ref,
  shallowRef,
} from "vue";
import { useI18n } from "vue-i18n";
import UserAvatar from "@/components/user-avatar/UserAvatar.vue";
import { usePluginModuleStore } from "@/stores/plugin";
import UserEditingModal from "./components/UserEditingModal.vue";
import UserPasswordChangeModal from "./components/UserPasswordChangeModal.vue";

const { t } = useI18n();
const { currentUser } = stores.currentUser();

const editingModal = ref(false);
const passwordChangeModal = ref(false);

const {
  data: user,
  isLoading,
  refetch,
} = useQuery({
  queryKey: ["user-detail", computed(() => currentUser?.user.metadata.name)],
  queryFn: async () => {
    const { data } = await consoleApiClient.user.getUserDetail({
      name: currentUser?.user.metadata.name || "",
    });
    return data;
  },
  enabled: computed(() => !!currentUser?.user.metadata.name),
});

const tabs = shallowRef<UserTab[]>([
  {
    id: "detail",
    label: t("core.user.detail.tabs.detail"),
    component: defineAsyncComponent({
      loader: () => import("./tabs/Detail.vue"),
      loadingComponent: VLoading,
    }),
    priority: 10,
  },
]);

// Collect user:detail:tabs:create extension points
const { pluginModules } = usePluginModuleStore();

onMounted(async () => {
  for (const pluginModule of pluginModules) {
    try {
      const callbackFunction =
        pluginModule?.extensionPoints?.["user:detail:tabs:create"];
      if (typeof callbackFunction !== "function") {
        continue;
      }

      const providers = await callbackFunction();

      tabs.value = [...tabs.value, ...providers].sort(
        (a, b) => a.priority - b.priority
      );
    } catch (error) {
      console.error(`Error processing plugin module:`, pluginModule, error);
    }
  }
});

const activeTab = ref(tabs.value[0].id);

const tabbarItems = computed(() =>
  tabs.value.map((tab) => ({ id: tab.id, label: tab.label }))
);

function onPasswordChangeModalClose() {
  passwordChangeModal.value = false;
  refetch();
}
</script>

<template>
  <UserEditingModal
    v-if="editingModal && user?.user"
    :user="user.user"
    @close="editingModal = false"
  />

  <UserPasswordChangeModal
    v-if="passwordChangeModal"
    :user="user?.user"
    @close="onPasswordChangeModalClose"
  />

  <VPageShell bleed>
    <template #header>
      <header class="bg-surface">
        <div
          class="px-[var(--ui-page-padding-inline)] py-[var(--ui-page-padding-block)]"
        >
          <div class="flex items-center justify-between gap-4">
            <div class="flex min-w-0 flex-row items-center gap-5">
              <div class="group relative h-20 w-20 shrink-0">
                <UserAvatar
                  :name="user?.user.metadata.name"
                  :is-current-user="true"
                />
              </div>
              <div class="min-w-0">
                <div class="flex min-w-0 items-center gap-2">
                  <h1 class="text-foreground truncate text-lg font-bold">
                    {{ user?.user.spec.displayName }}
                  </h1>
                </div>
                <span
                  v-if="!isLoading"
                  class="text-foreground-secondary block truncate text-sm"
                >
                  @{{ user?.user.metadata.name }}
                </span>
              </div>
            </div>
            <div class="inline-flex shrink-0 items-center gap-2">
              <VDropdown>
                <VButton color="neutral">
                  {{ $t("core.common.buttons.edit") }}
                </VButton>
                <template #popper>
                  <VDropdownItem @click="editingModal = true">
                    {{ $t("core.user.detail.actions.update_profile.title") }}
                  </VDropdownItem>
                  <VDropdownItem @click="passwordChangeModal = true">
                    {{ $t("core.user.detail.actions.change_password.title") }}
                  </VDropdownItem>
                </template>
              </VDropdown>
            </div>
          </div>
        </div>
      </header>
    </template>

    <section class="bg-surface">
      <VTabbar
        v-model:active-id="activeTab"
        :items="tabbarItems"
        class="w-full"
        variant="outline"
      ></VTabbar>
      <div
        class="px-[var(--ui-page-padding-inline)] py-[var(--ui-page-padding-block)]"
      >
        <template v-for="tab in tabs" :key="tab.id">
          <component
            :is="tab.component"
            v-if="activeTab === tab.id"
            :user="user"
          />
        </template>
      </div>
    </section>
  </VPageShell>
</template>
