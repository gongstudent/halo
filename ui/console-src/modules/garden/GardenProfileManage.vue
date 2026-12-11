<script lang="ts" setup>
import { submitForm } from "@formkit/core";
import {
  Dialog,
  IconAddCircle,
  IconDeleteBin,
  IconImageAddLine,
  IconRefreshLine,
  IconToolsFill,
  Toast,
  VButton,
  VCard,
  VEmpty,
  VLoading,
  VPageHeader,
  VPageShell,
  VSpace,
  VSwitch,
} from "@halo-dev/components";
import { utils, type AttachmentLike } from "@halo-dev/ui-shared";
import { useQuery } from "@tanstack/vue-query";
import { cloneDeep, isEqual } from "es-toolkit";
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from "vue";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave } from "vue-router";
import SubmitButton from "@/components/button/SubmitButton.vue";
import { gardenApi } from "./api";
import {
  emptyProfile,
  type FriendLink,
  type GardenProfile,
  type GardenProfileSpec,
  type NowItem,
  type TechStackGroup,
  type TimelineEvent,
  type ToolItem,
  type UsesCategory,
} from "./types";

const { t } = useI18n();
const formState = ref<GardenProfile>(emptyProfile());
const lastSavedSnapshot = shallowRef<GardenProfile>();
const saving = ref(false);
const nowProgressText = ref<string[]>([]);
// Seed with the empty profile so the form is guarded immediately on mount.
const isDirty = ref(true);

const attachmentSelectorVisible = ref(false);

function onAvatarSelect(attachments: AttachmentLike[]) {
  const url = attachments
    .map((attachment) => utils.attachment.getUrl(attachment))
    .find(Boolean);
  if (url) {
    formState.value.spec.avatar = url;
  }
  attachmentSelectorVisible.value = false;
}

const { data, isLoading, isFetching, refetch } = useQuery({
  queryKey: ["garden-profile"],
  queryFn: async () => (await gardenApi.getProfile()).data,
});

watch(
  data,
  (profile) => {
    if (!profile) {
      return;
    }
    formState.value = cloneDeep(profile);
    normalizeProfile(formState.value.spec);
    lastSavedSnapshot.value = cloneDeep(formState.value);
    isDirty.value = false;
    nowProgressText.value = formState.value.spec.nowItems.map((item) =>
      String(item.progress ?? 0)
    );
  },
  { immediate: true }
);

watchEffect(() => {
  isDirty.value =
    !lastSavedSnapshot.value ||
    !isEqual(formState.value, lastSavedSnapshot.value);
});

function showLeaveDialog(next: (valid?: boolean) => void) {
  Dialog.warning({
    title: t("core.garden.profile.unsaved_guard.title"),
    description: t("core.garden.profile.unsaved_guard.description"),
    confirmText: t("core.garden.profile.unsaved_guard.confirm_text"),
    cancelText: t("core.garden.profile.unsaved_guard.cancel_text"),
    confirmType: "danger",
    onConfirm: () => {
      next();
    },
    onCancel: () => {
      next(false);
    },
  });
}

onBeforeRouteLeave((_, __, next) => {
  if (!isDirty.value) {
    next();
    return;
  }
  showLeaveDialog(next);
});

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!isDirty.value) {
    return;
  }
  event.preventDefault();
  event.returnValue = "";
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
});

onUnmounted(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
});

const toolCategories = computed(() =>
  Array.from(
    new Set([
      "开发调试",
      "文本处理",
      "效率换算",
      "AI 辅助",
      ...formState.value.spec.tools
        .map((item) => item.category)
        .filter(Boolean),
    ])
  )
);

function normalizeProfile(spec: GardenProfileSpec) {
  spec.tools ||= [];
  spec.nowItems ||= [];
  spec.techStack ||= [];
  spec.uses ||= [];
  spec.timeline ||= [];
  spec.friendLinks ||= [];
  spec.enableLlmProxy ??= true;
  spec.commentWebhookUrl ??= "";
}

async function saveProfile() {
  try {
    saving.value = true;
    formState.value.spec.nowItems.forEach((item, index) => {
      item.progress = Number.parseInt(nowProgressText.value[index] || "0", 10);
      item.progress = Number.isNaN(item.progress) ? 0 : item.progress;
    });
    const { data: saved } = await gardenApi.saveProfile(formState.value);
    formState.value = cloneDeep(saved);
    normalizeProfile(formState.value.spec);
    lastSavedSnapshot.value = cloneDeep(formState.value);
    isDirty.value = false;
    Toast.success(t("core.common.toast.save_success"));
  } catch (error) {
    console.error("Failed to save garden profile", error);
    Toast.error(t("core.common.toast.save_failed_and_retry"));
  } finally {
    saving.value = false;
  }
}

function addTool() {
  const item: ToolItem = {
    id: `tool-${Date.now()}`,
    name: "",
    description: "",
    category: "开发调试",
    iconName: "",
  };
  formState.value.spec.tools.push(item);
}

function addNowItem() {
  const item: NowItem = { label: "", title: "", status: "", progress: 0 };
  formState.value.spec.nowItems.push(item);
  nowProgressText.value.push("0");
}

function addTechStackGroup() {
  const group: TechStackGroup = { title: "", items: [] };
  formState.value.spec.techStack.push(group);
}

function removeTechStackGroup(index: number) {
  formState.value.spec.techStack.splice(index, 1);
}

function addTechStackItem(group: TechStackGroup) {
  group.items.push({ name: "", note: "" });
}

function removeTechStackItem(group: TechStackGroup, index: number) {
  group.items.splice(index, 1);
}

function addUsesCategory() {
  const category: UsesCategory = {
    id: `uses-${Date.now()}`,
    title: "",
    items: [],
  };
  formState.value.spec.uses.push(category);
}

function removeUsesCategory(index: number) {
  formState.value.spec.uses.splice(index, 1);
}

function addUsesItem(category: UsesCategory) {
  category.items.push({ name: "", spec: "" });
}

function removeUsesItem(category: UsesCategory, index: number) {
  category.items.splice(index, 1);
}

function addTimeline() {
  const event: TimelineEvent = { year: "", title: "", description: "" };
  formState.value.spec.timeline.push(event);
}

function addFriendLink() {
  const link: FriendLink = { name: "", url: "", bio: "" };
  formState.value.spec.friendLinks.push(link);
}

function removeAt(items: unknown[], index: number) {
  items.splice(index, 1);
}

function removeNowItem(index: number) {
  formState.value.spec.nowItems.splice(index, 1);
  nowProgressText.value.splice(index, 1);
}
</script>

<template>
  <VPageShell>
    <template #header>
      <VPageHeader :title="$t('core.garden.profile.title')">
        <template #icon><IconToolsFill /></template>
        <template #actions>
          <VSpace>
            <VButton :loading="isFetching" @click="refetch()">
              <template #icon><IconRefreshLine /></template>
              {{ $t("core.common.buttons.refresh") }}
            </VButton>
            <SubmitButton
              :loading="saving"
              color="primary"
              :text="$t('core.common.buttons.save')"
              @submit="submitForm('garden-profile-form')"
            />
          </VSpace>
        </template>
      </VPageHeader>
    </template>

    <VLoading v-if="isLoading" />
    <VCard v-else :body-class="['p-4', 'sm:p-6']">
      <FormKit
        id="garden-profile-form"
        type="form"
        name="garden-profile-form"
        :config="{ validationVisibility: 'submit', submitBehavior: 'explicit' }"
        @submit="saveProfile"
      >
        <div class="grid gap-8">
          <section class="grid gap-5">
            <div>
              <h2
                class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
              >
                {{ $t("core.garden.profile.basic.title") }}
              </h2>
              <p class="mt-1 mb-0 text-sm text-gray-500">
                {{ $t("core.garden.profile.basic.description") }}
              </p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <FormKit
                v-model="formState.spec.authorName"
                type="text"
                name="authorName"
                :label="$t('core.garden.profile.fields.author_name')"
              />
              <FormKit
                v-model="formState.spec.bio"
                type="textarea"
                name="bio"
                :label="$t('core.garden.profile.fields.bio')"
                :placeholder="$t('core.garden.profile.fields.bio_placeholder')"
                rows="4"
                outer-class="sm:col-span-2"
              />
              <FormKit
                v-model="formState.spec.tagline"
                type="text"
                name="tagline"
                :label="$t('core.garden.profile.fields.tagline')"
              />
              <FormKit
                v-model="formState.spec.statusText"
                type="text"
                name="statusText"
                :label="$t('core.garden.profile.fields.status_text')"
              />
              <FormKit
                v-model="formState.spec.location"
                type="text"
                name="location"
                :label="$t('core.garden.profile.fields.location')"
              />
              <div class="flex flex-col gap-2">
                <FormKit
                  v-model="formState.spec.avatar"
                  type="url"
                  name="avatar"
                  :label="$t('core.garden.profile.fields.avatar')"
                  :help="$t('core.garden.profile.fields.avatar_help')"
                  :placeholder="
                    $t('core.garden.profile.fields.avatar_placeholder')
                  "
                />
                <VButton
                  size="sm"
                  class="self-start"
                  @click="attachmentSelectorVisible = true"
                >
                  <template #icon><IconImageAddLine /></template>
                  {{
                    $t(
                      "core.garden.profile.operations.select_avatar_attachment"
                    )
                  }}
                </VButton>
              </div>
              <FormKit
                v-model="formState.spec.siteStartDate"
                type="text"
                name="siteStartDate"
                :label="$t('core.garden.profile.fields.site_start_date')"
                :placeholder="
                  $t('core.garden.profile.fields.site_start_date_placeholder')
                "
              />
              <FormKit
                v-model="formState.spec.githubUrl"
                type="url"
                name="githubUrl"
                :label="$t('core.garden.profile.fields.github')"
              />
              <FormKit
                v-model="formState.spec.email"
                type="email"
                name="email"
                :label="$t('core.garden.profile.fields.email')"
              />
              <div
                class="flex items-center justify-between gap-4 rounded-md border border-gray-200 px-4 py-3 sm:col-span-2 dark:border-gray-800"
              >
                <div>
                  <div
                    class="text-sm font-medium text-gray-900 dark:text-gray-100"
                  >
                    {{ $t("core.garden.profile.fields.enable_llm_proxy") }}
                  </div>
                  <div class="mt-1 text-xs text-gray-500">
                    {{ $t("core.garden.profile.fields.enable_llm_proxy_help") }}
                  </div>
                </div>
                <VSwitch
                  id="garden-enable-llm-proxy"
                  v-model="formState.spec.enableLlmProxy"
                />
              </div>
              <FormKit
                v-model="formState.spec.commentWebhookUrl"
                type="url"
                name="commentWebhookUrl"
                :label="$t('core.garden.profile.fields.comment_webhook_url')"
                :help="
                  $t('core.garden.profile.fields.comment_webhook_url_help')
                "
                :placeholder="
                  $t(
                    'core.garden.profile.fields.comment_webhook_url_placeholder'
                  )
                "
                outer-class="sm:col-span-2"
              />
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.tools.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.tools.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addTool()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.common.buttons.add") }}
              </VButton>
            </div>
            <VEmpty
              v-if="!formState.spec.tools.length"
              :title="$t('core.garden.profile.tools.empty')"
              :message="$t('core.garden.profile.tools.empty_hint')"
            />
            <div v-else class="grid gap-4">
              <div
                v-for="(tool, index) in formState.spec.tools"
                :key="tool.id || index"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex items-center justify-between gap-2">
                  <span
                    class="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    {{
                      $t("core.garden.profile.tools.item", { index: index + 1 })
                    }}
                  </span>
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeAt(formState.spec.tools, index)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <div class="grid gap-4 sm:grid-cols-2">
                  <FormKit
                    v-model="tool.id"
                    type="text"
                    :name="`tool-id-${index}`"
                    :label="$t('core.garden.profile.tools.fields.id')"
                  />
                  <FormKit
                    v-model="tool.name"
                    type="text"
                    :name="`tool-name-${index}`"
                    :label="$t('core.garden.profile.tools.fields.name')"
                  />
                  <FormKit
                    v-model="tool.category"
                    type="select"
                    :name="`tool-category-${index}`"
                    :label="$t('core.garden.profile.tools.fields.category')"
                    :options="toolCategories"
                  />
                  <FormKit
                    v-model="tool.iconName"
                    type="text"
                    :name="`tool-icon-${index}`"
                    :label="$t('core.garden.profile.tools.fields.icon')"
                  />
                  <FormKit
                    v-model="tool.interactiveId"
                    type="select"
                    :name="`tool-interactive-${index}`"
                    :label="$t('core.garden.profile.tools.fields.interactive')"
                    :options="[
                      {
                        label: $t('core.garden.profile.tools.interactive.none'),
                        value: '',
                      },
                      {
                        label: 'JSON 格式化 (JSON Formatter)',
                        value: 'json-formatter',
                      },
                      {
                        label: 'AI 接口测活 (LLM Health Check)',
                        value: 'llm-health-check',
                      },
                      {
                        label: 'JSON / 文本 Diff 对比 (JSON & Text Diff)',
                        value: 'text-diff',
                      },
                    ]"
                  />
                  <FormKit
                    v-model="tool.badge"
                    type="text"
                    :name="`tool-badge-${index}`"
                    :label="$t('core.garden.profile.tools.fields.badge')"
                  />
                </div>
                <FormKit
                  v-model="tool.description"
                  type="textarea"
                  :name="`tool-description-${index}`"
                  :label="$t('core.garden.profile.tools.fields.description')"
                  rows="2"
                  outer-class="mt-4"
                />
              </div>
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.now.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.now.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addNowItem()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.common.buttons.add") }}
              </VButton>
            </div>
            <div
              v-if="formState.spec.nowItems.length"
              class="grid gap-4 sm:grid-cols-2"
            >
              <div
                v-for="(item, index) in formState.spec.nowItems"
                :key="index"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex justify-end">
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeNowItem(index)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <div class="grid gap-3">
                  <FormKit
                    v-model="item.label"
                    type="text"
                    :name="`now-label-${index}`"
                    :label="$t('core.garden.profile.now.fields.label')"
                  />
                  <FormKit
                    v-model="item.title"
                    type="text"
                    :name="`now-title-${index}`"
                    :label="$t('core.garden.profile.now.fields.title')"
                  />
                  <FormKit
                    v-model="item.status"
                    type="text"
                    :name="`now-status-${index}`"
                    :label="$t('core.garden.profile.now.fields.status')"
                  />
                  <FormKit
                    v-model="nowProgressText[index]"
                    type="text"
                    :name="`now-progress-${index}`"
                    :label="$t('core.garden.profile.now.fields.progress')"
                  />
                </div>
              </div>
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.tech.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.tech.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addTechStackGroup()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.garden.profile.tech.add_group") }}
              </VButton>
            </div>
            <div v-if="formState.spec.techStack.length" class="grid gap-4">
              <div
                v-for="(group, groupIndex) in formState.spec.techStack"
                :key="groupIndex"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex items-center justify-between gap-2">
                  <span
                    class="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    {{
                      $t("core.garden.profile.tech.group", {
                        index: groupIndex + 1,
                      })
                    }}
                  </span>
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeTechStackGroup(groupIndex)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <FormKit
                  v-model="group.title"
                  type="text"
                  :name="`tech-title-${groupIndex}`"
                  :label="$t('core.garden.profile.tech.fields.group_title')"
                />
                <div class="mt-3 grid gap-3">
                  <div
                    v-for="(item, itemIndex) in group.items"
                    :key="itemIndex"
                    class="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <FormKit
                      v-model="item.name"
                      type="text"
                      :name="`tech-name-${groupIndex}-${itemIndex}`"
                      :label="$t('core.garden.profile.tech.fields.name')"
                    />
                    <FormKit
                      v-model="item.note"
                      type="text"
                      :name="`tech-note-${groupIndex}-${itemIndex}`"
                      :label="$t('core.garden.profile.tech.fields.note')"
                    />
                    <VButton
                      type="danger"
                      @click="removeTechStackItem(group, itemIndex)"
                    >
                      <template #icon><IconDeleteBin /></template>
                    </VButton>
                  </div>
                </div>
                <VButton
                  size="sm"
                  class="mt-3"
                  @click="addTechStackItem(group)"
                >
                  <template #icon><IconAddCircle /></template>
                  {{ $t("core.garden.profile.tech.add_item") }}
                </VButton>
              </div>
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.uses.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.uses.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addUsesCategory()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.garden.profile.uses.add_category") }}
              </VButton>
            </div>
            <div v-if="formState.spec.uses.length" class="grid gap-4">
              <div
                v-for="(category, categoryIndex) in formState.spec.uses"
                :key="category.id || categoryIndex"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex items-center justify-between gap-2">
                  <span
                    class="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    {{
                      $t("core.garden.profile.uses.category", {
                        index: categoryIndex + 1,
                      })
                    }}
                  </span>
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeUsesCategory(categoryIndex)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <div class="grid gap-4 sm:grid-cols-2">
                  <FormKit
                    v-model="category.id"
                    type="text"
                    :name="`uses-id-${categoryIndex}`"
                    :label="$t('core.garden.profile.uses.fields.id')"
                  />
                  <FormKit
                    v-model="category.title"
                    type="text"
                    :name="`uses-title-${categoryIndex}`"
                    :label="$t('core.garden.profile.uses.fields.title')"
                  />
                </div>
                <div class="mt-3 grid gap-3">
                  <div
                    v-for="(item, itemIndex) in category.items"
                    :key="itemIndex"
                    class="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <FormKit
                      v-model="item.name"
                      type="text"
                      :name="`uses-name-${categoryIndex}-${itemIndex}`"
                      :label="$t('core.garden.profile.uses.fields.name')"
                    />
                    <FormKit
                      v-model="item.spec"
                      type="text"
                      :name="`uses-spec-${categoryIndex}-${itemIndex}`"
                      :label="$t('core.garden.profile.uses.fields.spec')"
                    />
                    <VButton
                      type="danger"
                      @click="removeUsesItem(category, itemIndex)"
                    >
                      <template #icon><IconDeleteBin /></template>
                    </VButton>
                  </div>
                </div>
                <VButton size="sm" class="mt-3" @click="addUsesItem(category)">
                  <template #icon><IconAddCircle /></template>
                  {{ $t("core.garden.profile.uses.add_item") }}
                </VButton>
              </div>
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.timeline.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.timeline.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addTimeline()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.common.buttons.add") }}
              </VButton>
            </div>
            <div v-if="formState.spec.timeline.length" class="grid gap-3">
              <div
                v-for="(event, index) in formState.spec.timeline"
                :key="index"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex justify-end">
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeAt(formState.spec.timeline, index)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <div class="grid gap-4 sm:grid-cols-[160px_1fr]">
                  <FormKit
                    v-model="event.year"
                    type="text"
                    :name="`timeline-year-${index}`"
                    :label="$t('core.garden.profile.timeline.fields.year')"
                  />
                  <FormKit
                    v-model="event.title"
                    type="text"
                    :name="`timeline-title-${index}`"
                    :label="$t('core.garden.profile.timeline.fields.title')"
                  />
                </div>
                <FormKit
                  v-model="event.description"
                  type="textarea"
                  :name="`timeline-description-${index}`"
                  :label="$t('core.garden.profile.timeline.fields.description')"
                  rows="2"
                  outer-class="mt-4"
                />
              </div>
            </div>
          </section>

          <section class="grid gap-4">
            <div
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2
                  class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                  {{ $t("core.garden.profile.friends.title") }}
                </h2>
                <p class="mt-1 mb-0 text-sm text-gray-500">
                  {{ $t("core.garden.profile.friends.description") }}
                </p>
              </div>
              <VButton size="sm" @click="addFriendLink()">
                <template #icon><IconAddCircle /></template>
                {{ $t("core.common.buttons.add") }}
              </VButton>
            </div>
            <div v-if="formState.spec.friendLinks.length" class="grid gap-3">
              <div
                v-for="(link, index) in formState.spec.friendLinks"
                :key="index"
                class="rounded-md border border-gray-200 p-4 dark:border-gray-800"
              >
                <div class="mb-3 flex justify-end">
                  <VButton
                    size="sm"
                    type="danger"
                    @click="removeAt(formState.spec.friendLinks, index)"
                  >
                    <template #icon><IconDeleteBin /></template>
                    {{ $t("core.common.buttons.delete") }}
                  </VButton>
                </div>
                <div class="grid gap-4 sm:grid-cols-2">
                  <FormKit
                    v-model="link.name"
                    type="text"
                    :name="`friend-name-${index}`"
                    :label="$t('core.garden.profile.friends.fields.name')"
                  />
                  <FormKit
                    v-model="link.url"
                    type="url"
                    :name="`friend-url-${index}`"
                    :label="$t('core.garden.profile.friends.fields.url')"
                  />
                </div>
                <FormKit
                  v-model="link.bio"
                  type="textarea"
                  :name="`friend-bio-${index}`"
                  :label="$t('core.garden.profile.friends.fields.bio')"
                  rows="2"
                  outer-class="mt-4"
                />
              </div>
            </div>
          </section>
        </div>
      </FormKit>
    </VCard>
  </VPageShell>

  <AttachmentSelectorModal
    v-if="attachmentSelectorVisible"
    :accepts="['image/*']"
    @select="onAvatarSelect"
    @close="attachmentSelectorVisible = false"
  />
</template>

<style scoped>
@reference "../../../src/styles/tailwind.css";
</style>
