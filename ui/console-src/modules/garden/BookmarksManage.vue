<script lang="ts" setup>
import { submitForm } from "@formkit/core";
import {
  Dialog,
  IconAddCircle,
  IconBookRead,
  IconDeleteBin,
  IconRefreshLine,
  IconRiPencilFill,
  Toast,
  VButton,
  VCard,
  VEmpty,
  VLoading,
  VModal,
  VPageHeader,
  VPageShell,
  VSpace,
  VTag,
} from "@halo-dev/components";
import { useQuery } from "@tanstack/vue-query";
import { cloneDeep } from "es-toolkit";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import SubmitButton from "@/components/button/SubmitButton.vue";
import { gardenApi } from "./api";
import { emptyBookmark, type GardenBookmark } from "./types";

interface BookmarkGroup {
  id: string;
  title: string;
  description: string;
  order: number;
  items: GardenBookmark[];
}

const { t } = useI18n();
const editingBookmark = ref<GardenBookmark>();
const editingModalVisible = ref(false);
const formState = ref<GardenBookmark>(emptyBookmark());
const saving = ref(false);
const tagsText = ref("");
const groupOrderText = ref("0");
const orderText = ref("0");
const failedFavicons = ref<Record<string, boolean>>({});

const { data, isLoading, isFetching, refetch } = useQuery({
  queryKey: ["garden-bookmarks"],
  queryFn: async () => (await gardenApi.listBookmarks()).data,
  refetchInterval(data) {
    return Array.isArray(data?.items) &&
      data.items.some((bookmark) => bookmark.metadata.deletionTimestamp)
      ? 1000
      : false;
  },
});

const groups = computed<BookmarkGroup[]>(() => {
  const result = new Map<string, BookmarkGroup>();
  const items = Array.isArray(data.value?.items) ? data.value.items : [];
  for (const bookmark of items) {
    const groupId = bookmark.spec.groupId || "uncategorized";
    if (!result.has(groupId)) {
      result.set(groupId, {
        id: groupId,
        title:
          bookmark.spec.groupTitle || t("core.garden.bookmarks.uncategorized"),
        description: bookmark.spec.groupDescription || "",
        order: bookmark.spec.groupOrder || 0,
        items: [],
      });
    }
    result.get(groupId)?.items.push(bookmark);
  }
  return [...result.values()]
    .sort(
      (left, right) =>
        left.order - right.order || left.title.localeCompare(right.title)
    )
    .map((group) => ({
      ...group,
      items: group.items.sort(
        (left, right) =>
          (left.spec.order || 0) - (right.spec.order || 0) ||
          left.spec.name.localeCompare(right.spec.name)
      ),
    }));
});

function openEditor(bookmark?: GardenBookmark) {
  editingBookmark.value = bookmark;
  formState.value = bookmark ? cloneDeep(bookmark) : nextBookmark();
  tagsText.value = (formState.value.spec.tags || []).join(", ");
  groupOrderText.value = String(formState.value.spec.groupOrder || 0);
  orderText.value = String(formState.value.spec.order || 0);
  editingModalVisible.value = true;
}

function closeEditor() {
  editingBookmark.value = undefined;
  editingModalVisible.value = false;
}

function nextBookmark() {
  const bookmark = emptyBookmark();
  const lastGroup = groups.value.at(-1);
  if (lastGroup) {
    bookmark.spec.groupId = lastGroup.id;
    bookmark.spec.groupTitle = lastGroup.title;
    bookmark.spec.groupDescription = lastGroup.description;
    bookmark.spec.groupOrder = lastGroup.order;
    bookmark.spec.order = lastGroup.items.length + 1;
  }
  return bookmark;
}

async function saveBookmark() {
  formState.value.spec.tags = splitTags(tagsText.value);
  formState.value.spec.groupOrder =
    Number.parseInt(groupOrderText.value, 10) || 0;
  formState.value.spec.order = Number.parseInt(orderText.value, 10) || 0;
  if (
    !formState.value.spec.groupId.trim() ||
    !formState.value.spec.groupTitle.trim() ||
    !formState.value.spec.name.trim() ||
    !formState.value.spec.url.trim()
  ) {
    Toast.warning(t("core.garden.bookmarks.form.required"));
    return;
  }
  try {
    saving.value = true;
    const name = editingBookmark.value?.metadata.name;
    if (name) {
      await gardenApi.updateBookmark(name, formState.value);
    } else {
      await gardenApi.createBookmark(formState.value);
    }
    await refetch();
    Toast.success(t("core.common.toast.save_success"));
    closeEditor();
  } catch (error) {
    console.error("Failed to save garden bookmark", error);
    Toast.error(t("core.common.toast.save_failed_and_retry"));
  } finally {
    saving.value = false;
  }
}

function deleteBookmark(bookmark: GardenBookmark) {
  Dialog.warning({
    title: t("core.garden.bookmarks.delete.title"),
    description: t("core.garden.bookmarks.delete.description"),
    confirmText: t("core.common.buttons.delete"),
    confirmType: "danger",
    onConfirm: async () => {
      try {
        await gardenApi.deleteBookmark(bookmark.metadata.name || "");
        Toast.success(t("core.common.toast.delete_success"));
        await refetch();
      } catch (error) {
        console.error("Failed to delete garden bookmark", error);
        Toast.error(t("core.garden.operations.delete_failed"));
      }
    },
  });
}

function splitTags(value: string) {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function updateGroupDefaults() {
  const group = groups.value.find(
    (item) => item.id === formState.value.spec.groupId
  );
  if (!group) {
    return;
  }
  formState.value.spec.groupTitle = group.title;
  formState.value.spec.groupDescription = group.description;
  formState.value.spec.groupOrder = group.order;
}
</script>

<template>
  <VModal
    v-if="editingModalVisible"
    :title="
      editingBookmark
        ? $t('core.garden.bookmarks.form.edit_title')
        : $t('core.garden.bookmarks.form.create_title')
    "
    :width="720"
    :mount-to-body="true"
    :centered="false"
    @close="closeEditor"
  >
    <FormKit
      id="garden-bookmark-form"
      type="form"
      name="garden-bookmark-form"
      :config="{ validationVisibility: 'submit', submitBehavior: 'explicit' }"
      @submit="saveBookmark"
    >
      <div class="grid gap-6">
        <fieldset class="grid gap-4 border-0 p-0">
          <legend
            class="mb-1 text-sm font-medium text-gray-900 dark:text-gray-100"
          >
            {{ $t("core.garden.bookmarks.form.group") }}
          </legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <FormKit
              v-model="formState.spec.groupId"
              type="text"
              name="groupId"
              :label="$t('core.garden.bookmarks.form.group_id.label')"
              :placeholder="
                $t('core.garden.bookmarks.form.group_id.placeholder')
              "
              validation="required"
              @blur="updateGroupDefaults"
            />
            <FormKit
              v-model="formState.spec.groupTitle"
              type="text"
              name="groupTitle"
              :label="$t('core.garden.bookmarks.form.group_title.label')"
              validation="required"
            />
            <FormKit
              v-model="groupOrderText"
              type="text"
              name="groupOrder"
              :label="$t('core.garden.bookmarks.form.group_order.label')"
            />
          </div>
          <FormKit
            v-model="formState.spec.groupDescription"
            type="textarea"
            name="groupDescription"
            :label="$t('core.garden.bookmarks.form.group_description.label')"
            rows="2"
          />
        </fieldset>

        <fieldset class="grid gap-4 border-0 p-0">
          <legend
            class="mb-1 text-sm font-medium text-gray-900 dark:text-gray-100"
          >
            {{ $t("core.garden.bookmarks.form.bookmark") }}
          </legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <FormKit
              v-model="formState.spec.name"
              type="text"
              name="name"
              :label="$t('core.garden.bookmarks.form.name.label')"
              validation="required"
            />
            <FormKit
              v-model="orderText"
              type="text"
              name="order"
              :label="$t('core.garden.bookmarks.form.order.label')"
            />
          </div>
          <FormKit
            v-model="formState.spec.url"
            type="url"
            name="url"
            :label="$t('core.garden.bookmarks.form.url.label')"
            :placeholder="$t('core.garden.bookmarks.form.url.placeholder')"
            validation="required|url"
          />
          <FormKit
            v-model="formState.spec.faviconUrl"
            type="url"
            name="faviconUrl"
            :label="$t('core.garden.bookmarks.form.favicon.label')"
            :placeholder="$t('core.garden.bookmarks.form.favicon.placeholder')"
          />
          <FormKit
            v-model="formState.spec.comment"
            type="textarea"
            name="comment"
            :label="$t('core.garden.bookmarks.form.comment.label')"
            rows="3"
          />
          <FormKit
            v-model="tagsText"
            type="text"
            name="tags"
            :label="$t('core.garden.bookmarks.form.tags.label')"
            :help="$t('core.garden.bookmarks.form.tags.help')"
          />
        </fieldset>
      </div>
    </FormKit>
    <template #footer>
      <VSpace>
        <SubmitButton
          :loading="saving"
          color="primary"
          :text="$t('core.common.buttons.save')"
          @submit="submitForm('garden-bookmark-form')"
        />
        <VButton @click="closeEditor">
          {{ $t("core.common.buttons.cancel") }}
        </VButton>
      </VSpace>
    </template>
  </VModal>

  <VPageShell>
    <template #header>
      <VPageHeader :title="$t('core.garden.bookmarks.title')">
        <template #icon><IconBookRead /></template>
        <template #actions>
          <VButton color="primary" @click="openEditor()">
            <template #icon><IconAddCircle /></template>
            {{ $t("core.common.buttons.new") }}
          </VButton>
        </template>
      </VPageHeader>
    </template>

    <VCard flush>
      <template #toolbar>
        <div
          class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div class="text-base font-medium">
              {{
                $t("core.garden.bookmarks.count", {
                  groups: groups.length,
                  count: data?.total || 0,
                })
              }}
            </div>
            <div class="mt-1 text-sm text-gray-500">
              {{ $t("core.garden.bookmarks.subtitle") }}
            </div>
          </div>
          <VButton :loading="isFetching" @click="refetch()">
            <template #icon><IconRefreshLine /></template>
            {{ $t("core.common.buttons.refresh") }}
          </VButton>
        </div>
      </template>

      <VLoading v-if="isLoading" />
      <VEmpty
        v-else-if="!groups.length"
        :title="$t('core.garden.bookmarks.empty.title')"
        :message="$t('core.garden.bookmarks.empty.message')"
      >
        <template #actions>
          <VButton color="primary" @click="openEditor()">
            <template #icon><IconAddCircle /></template>
            {{ $t("core.common.buttons.new") }}
          </VButton>
        </template>
      </VEmpty>
      <div v-else class="divide-y divide-gray-200 dark:divide-gray-800">
        <section
          v-for="group in groups"
          :key="group.id"
          class="px-4 py-5 sm:px-6"
        >
          <div class="mb-4">
            <h2
              class="m-0 text-base font-semibold text-gray-900 dark:text-gray-100"
            >
              {{ group.title }}
            </h2>
            <p v-if="group.description" class="mt-1 mb-0 text-sm text-gray-500">
              {{ group.description }}
            </p>
          </div>
          <div class="divide-y divide-gray-100 dark:divide-gray-800">
            <div
              v-for="bookmark in group.items"
              :key="bookmark.metadata.name"
              class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="flex min-w-0 items-start gap-3">
                <img
                  v-if="
                    bookmark.spec.faviconUrl &&
                    !failedFavicons[bookmark.metadata.name || bookmark.spec.url]
                  "
                  :src="bookmark.spec.faviconUrl"
                  alt=""
                  class="bg-surface mt-0.5 h-5 w-5 shrink-0 rounded object-contain p-0.5"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                  @error="
                    failedFavicons[
                      bookmark.metadata.name || bookmark.spec.url
                    ] = true
                  "
                />
                <div
                  v-else
                  class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-50 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  {{ bookmark.spec.name.slice(0, 1).toUpperCase() }}
                </div>
                <div class="min-w-0">
                  <a
                    :href="bookmark.spec.url"
                    target="_blank"
                    rel="noreferrer"
                    class="text-sm font-medium break-all text-gray-900 hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400"
                  >
                    {{ bookmark.spec.name }}
                  </a>
                  <p
                    v-if="bookmark.spec.comment"
                    class="mt-1 mb-0 text-xs break-words text-gray-500"
                  >
                    {{ bookmark.spec.comment }}
                  </p>
                  <div
                    v-if="bookmark.spec.tags?.length"
                    class="mt-2 flex flex-wrap gap-1.5"
                  >
                    <VTag v-for="tag in bookmark.spec.tags" :key="tag">
                      {{ tag }}
                    </VTag>
                  </div>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <VButton size="sm" @click="openEditor(bookmark)">
                  <template #icon><IconRiPencilFill /></template>
                  {{ $t("core.common.buttons.edit") }}
                </VButton>
                <VButton
                  size="sm"
                  type="danger"
                  @click="deleteBookmark(bookmark)"
                >
                  <template #icon><IconDeleteBin /></template>
                  {{ $t("core.common.buttons.delete") }}
                </VButton>
              </div>
            </div>
          </div>
        </section>
      </div>
    </VCard>
  </VPageShell>
</template>

<style scoped>
@reference "../../../src/styles/tailwind.css";
</style>
