<script lang="ts" setup>
import { submitForm } from "@formkit/core";
import {
  Dialog,
  IconAddCircle,
  IconDeleteBin,
  IconMessage,
  IconRiPencilFill,
  IconRefreshLine,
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
import IconFireLine from "~icons/ri/fire-line";
import IconLightbulbLine from "~icons/ri/lightbulb-line";
import IconThumbUpLine from "~icons/ri/thumb-up-line";
import SubmitButton from "@/components/button/SubmitButton.vue";
import { gardenApi } from "./api";
import { emptyMemo, type GardenMemo } from "./types";

const { t } = useI18n();
const editingMemo = ref<GardenMemo>();
const editingModalVisible = ref(false);
const formState = ref<GardenMemo>(emptyMemo());
const saving = ref(false);
const memoName = ref("");
const tagsText = ref("");
const imagesText = ref("");
const publishedAtInput = ref("");

const { data, isLoading, isFetching, refetch } = useQuery({
  queryKey: ["garden-memos"],
  queryFn: async () => (await gardenApi.listMemos()).data,
  refetchInterval(data) {
    return data?.items.some((memo) => memo.metadata.deletionTimestamp)
      ? 1000
      : false;
  },
});

const memos = computed(() =>
  [...(data.value?.items || [])].sort(
    (left, right) =>
      new Date(right.spec.publishedAt || 0).getTime() -
      new Date(left.spec.publishedAt || 0).getTime()
  )
);

function openEditor(memo?: GardenMemo) {
  editingMemo.value = memo;
  formState.value = memo ? cloneDeep(memo) : emptyMemo();
  memoName.value = memo?.metadata.name || "";
  tagsText.value = (formState.value.spec.tags || []).join(", ");
  imagesText.value = (formState.value.spec.images || []).join("\n");
  publishedAtInput.value = toLocalInputValue(formState.value.spec.publishedAt);
  editingModalVisible.value = true;
}

function closeEditor() {
  editingMemo.value = undefined;
  editingModalVisible.value = false;
}

async function saveMemo() {
  if (!formState.value.spec.content.trim()) {
    Toast.warning(t("core.garden.memos.form.content_required"));
    return;
  }
  try {
    saving.value = true;
    formState.value.spec.tags = splitTags(tagsText.value);
    formState.value.spec.images = splitLines(imagesText.value);
    formState.value.spec.thumbsUp = clampReactionCount(
      formState.value.spec.thumbsUp
    );
    formState.value.spec.idea = clampReactionCount(formState.value.spec.idea);
    formState.value.spec.fire = clampReactionCount(formState.value.spec.fire);
    if (publishedAtInput.value) {
      formState.value.spec.publishedAt = new Date(
        publishedAtInput.value
      ).toISOString();
    }
    const name = editingMemo.value?.metadata.name;
    if (name) {
      await gardenApi.updateMemo(name, formState.value);
    } else {
      const trimmedName = memoName.value.trim();
      formState.value.metadata.name = trimmedName || undefined;
      await gardenApi.createMemo(formState.value);
    }
    await refetch();
    Toast.success(t("core.common.toast.save_success"));
    closeEditor();
  } catch (error) {
    console.error("Failed to save garden memo", error);
    Toast.error(t("core.common.toast.save_failed_and_retry"));
  } finally {
    saving.value = false;
  }
}

function deleteMemo(memo: GardenMemo) {
  Dialog.warning({
    title: t("core.garden.memos.delete.title"),
    description: t("core.garden.memos.delete.description"),
    confirmText: t("core.common.buttons.delete"),
    confirmType: "danger",
    onConfirm: async () => {
      try {
        await gardenApi.deleteMemo(memo.metadata.name || "");
        Toast.success(t("core.common.toast.delete_success"));
        await refetch();
      } catch (error) {
        console.error("Failed to delete garden memo", error);
        Toast.error(t("core.garden.operations.delete_failed"));
      }
    },
  });
}

function formatDate(value?: string) {
  if (!value) {
    return t("core.garden.memos.not_published");
  }
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function toLocalInputValue(value?: string) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function splitTags(value: string) {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function clampReactionCount(value: number | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0;
}
</script>

<template>
  <VModal
    v-if="editingModalVisible"
    :title="
      editingMemo
        ? $t('core.garden.memos.form.edit_title')
        : $t('core.garden.memos.form.create_title')
    "
    :width="720"
    :mount-to-body="true"
    :centered="false"
    @close="closeEditor"
  >
    <FormKit
      id="garden-memo-form"
      type="form"
      name="garden-memo-form"
      :config="{ validationVisibility: 'submit', submitBehavior: 'explicit' }"
      @submit="saveMemo"
    >
      <div class="grid gap-5">
        <FormKit
          v-if="editingMemo"
          :model-value="memoName"
          type="text"
          name="memoId"
          :label="$t('core.garden.memos.form.memo_id.label')"
          :help="$t('core.garden.memos.form.memo_id.locked_help')"
          disabled
        />
        <FormKit
          v-else
          v-model="memoName"
          type="text"
          name="memoId"
          :label="$t('core.garden.memos.form.memo_id.label')"
          :help="$t('core.garden.memos.form.memo_id.help')"
          :placeholder="$t('core.garden.memos.form.memo_id.placeholder')"
        />
        <FormKit
          v-model="formState.spec.content"
          type="textarea"
          name="content"
          :label="$t('core.garden.memos.form.content.label')"
          :placeholder="$t('core.garden.memos.form.content.placeholder')"
          rows="7"
          validation="required"
        />
        <div class="grid gap-5 sm:grid-cols-2">
          <FormKit
            v-model="tagsText"
            type="text"
            name="tags"
            :label="$t('core.garden.memos.form.tags.label')"
            :help="$t('core.garden.memos.form.tags.help')"
            :placeholder="$t('core.garden.memos.form.tags.placeholder')"
          />
          <FormKit
            v-model="publishedAtInput"
            type="datetime-local"
            name="publishedAt"
            :label="$t('core.garden.memos.form.published_at.label')"
          />
          <FormKit
            v-model="formState.spec.device"
            type="text"
            name="device"
            :label="$t('core.garden.memos.form.device.label')"
            :placeholder="$t('core.garden.memos.form.device.placeholder')"
          />
          <FormKit
            v-model="formState.spec.location"
            type="text"
            name="location"
            :label="$t('core.garden.memos.form.location.label')"
            :placeholder="$t('core.garden.memos.form.location.placeholder')"
          />
        </div>
        <div class="grid gap-5 sm:grid-cols-3">
          <FormKit
            v-model="formState.spec.thumbsUp"
            type="number"
            number
            name="thumbsUp"
            min="0"
            step="1"
            :label="$t('core.garden.memos.form.thumbs_up.label')"
          />
          <FormKit
            v-model="formState.spec.idea"
            type="number"
            number
            name="idea"
            min="0"
            step="1"
            :label="$t('core.garden.memos.form.idea.label')"
          />
          <FormKit
            v-model="formState.spec.fire"
            type="number"
            number
            name="fire"
            min="0"
            step="1"
            :label="$t('core.garden.memos.form.fire.label')"
          />
        </div>
        <FormKit
          v-model="imagesText"
          type="textarea"
          name="images"
          :label="$t('core.garden.memos.form.images.label')"
          :help="$t('core.garden.memos.form.images.help')"
          :placeholder="$t('core.garden.memos.form.images.placeholder')"
          rows="4"
        />
      </div>
    </FormKit>
    <template #footer>
      <VSpace>
        <SubmitButton
          :loading="saving"
          color="primary"
          :text="$t('core.common.buttons.save')"
          @submit="submitForm('garden-memo-form')"
        />
        <VButton @click="closeEditor">
          {{ $t("core.common.buttons.cancel") }}
        </VButton>
      </VSpace>
    </template>
  </VModal>

  <VPageShell>
    <template #header>
      <VPageHeader :title="$t('core.garden.memos.title')">
        <template #icon><IconMessage /></template>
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
                $t("core.garden.memos.count", {
                  count: memos.length,
                })
              }}
            </div>
            <div class="mt-1 text-sm text-gray-500">
              {{ $t("core.garden.memos.subtitle") }}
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
        v-else-if="!memos.length"
        :title="$t('core.garden.memos.empty.title')"
        :message="$t('core.garden.memos.empty.message')"
      >
        <template #actions>
          <VButton color="primary" @click="openEditor()">
            <template #icon><IconAddCircle /></template>
            {{ $t("core.common.buttons.new") }}
          </VButton>
        </template>
      </VEmpty>
      <div v-else class="divide-y divide-gray-200 dark:divide-gray-800">
        <article
          v-for="memo in memos"
          :key="memo.metadata.name"
          class="px-4 py-5 sm:px-6"
        >
          <div class="flex flex-col gap-4 lg:flex-row lg:justify-between">
            <div class="min-w-0 flex-1">
              <p
                class="m-0 text-sm leading-7 whitespace-pre-wrap text-gray-900 dark:text-gray-100"
              >
                {{ memo.spec.content }}
              </p>
              <div
                v-if="memo.spec.tags?.length"
                class="mt-3 flex flex-wrap gap-2"
              >
                <VTag v-for="tag in memo.spec.tags" :key="tag">
                  {{ tag }}
                </VTag>
              </div>
              <div
                class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500"
              >
                <code
                  v-if="memo.metadata.name"
                  class="inline-flex items-center rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
                  :title="memo.metadata.name"
                >
                  {{ memo.metadata.name }}
                </code>
                <span>{{ formatDate(memo.spec.publishedAt) }}</span>
                <span v-if="memo.spec.device">{{ memo.spec.device }}</span>
                <span v-if="memo.spec.location">{{ memo.spec.location }}</span>
                <span>{{
                  $t("core.garden.memos.images_count", {
                    count: memo.spec.images?.length || 0,
                  })
                }}</span>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-3">
              <div
                class="flex items-center gap-2.5 rounded-md border border-gray-200 px-3 py-1.5 text-xs text-gray-600 tabular-nums dark:border-gray-800 dark:text-gray-400"
              >
                <span class="inline-flex items-center gap-1">
                  <IconThumbUpLine class="h-3.5 w-3.5" />
                  {{ memo.spec.thumbsUp || 0 }}
                </span>
                <span class="inline-flex items-center gap-1">
                  <IconLightbulbLine class="h-3.5 w-3.5" />
                  {{ memo.spec.idea || 0 }}
                </span>
                <span class="inline-flex items-center gap-1">
                  <IconFireLine class="h-3.5 w-3.5" />
                  {{ memo.spec.fire || 0 }}
                </span>
              </div>
              <VButton size="sm" @click="openEditor(memo)">
                <template #icon><IconRiPencilFill /></template>
                {{ $t("core.common.buttons.edit") }}
              </VButton>
              <VButton size="sm" type="danger" @click="deleteMemo(memo)">
                <template #icon><IconDeleteBin /></template>
                {{ $t("core.common.buttons.delete") }}
              </VButton>
            </div>
          </div>
        </article>
      </div>
    </VCard>
  </VPageShell>
</template>

<style scoped>
@reference "../../../src/styles/tailwind.css";
</style>
