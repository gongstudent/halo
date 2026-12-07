<script lang="ts" setup>
import type { Contributor } from "@halo-dev/api-client";
import { VAvatar, VAvatarGroup } from "@halo-dev/components";
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    owner?: Contributor;
    contributors: Contributor[];
  }>(),
  {
    owner: undefined,
  }
);

const contributorsWithoutOwner = computed(() =>
  props.contributors.filter(
    (contributor) => contributor.name !== props.owner?.name
  )
);
</script>

<template>
  <VAvatarGroup size="xs" circle>
    <VAvatar
      v-if="owner"
      v-tooltip="owner?.displayName"
      :src="owner.avatar"
      :alt="owner.displayName"
    />
    <VAvatar
      v-for="contributor in contributorsWithoutOwner"
      :key="contributor.name"
      v-tooltip="contributor.displayName"
      :src="contributor.avatar"
      :alt="contributor.displayName"
    ></VAvatar>
  </VAvatarGroup>
</template>
