<script lang="ts" setup>
import WidgetCard from "@console/modules/dashboard/components/WidgetCard.vue";
import { gardenApi } from "@console/modules/garden/api";
import { IconMessage } from "@halo-dev/components";
import NumberFlow from "@number-flow/vue";
import { useQuery } from "@tanstack/vue-query";

defineProps<{
  config: {
    enable_animation: boolean;
  };
}>();

const { data: total } = useQuery({
  queryKey: ["widget-garden-memo-count"],
  queryFn: async () => {
    const { data } = await gardenApi.listMemos();
    return data?.total ?? (Array.isArray(data?.items) ? data.items.length : 0);
  },
});
</script>
<template>
  <WidgetCard>
    <div class="flex h-full px-4 py-3">
      <div class="flex items-center gap-4">
        <span
          class="bg-surface-muted text-foreground-secondary rounded-full p-2.5"
        >
          <IconMessage class="h-5 w-5" />
        </span>

        <div class="flex flex-col">
          <span class="text-foreground-muted text-sm">
            {{ $t("core.dashboard.widgets.presets.memo_stats.title") }}
          </span>
          <NumberFlow
            v-if="config.enable_animation"
            class="text-foreground text-2xl font-medium"
            :value="total || 0"
            :format="{ notation: 'compact' }"
          >
          </NumberFlow>
          <span v-else class="text-foreground text-2xl font-medium">
            {{ total || 0 }}
          </span>
        </div>
      </div>
    </div>
  </WidgetCard>
</template>
