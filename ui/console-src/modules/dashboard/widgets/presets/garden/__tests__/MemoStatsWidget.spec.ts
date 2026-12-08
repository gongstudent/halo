import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { nextTick } from "vue";
import MemoStatsWidget from "../MemoStatsWidget.vue";

const { listMemos } = vi.hoisted(() => ({
  listMemos: vi.fn(),
}));

vi.mock("@console/modules/garden/api", () => ({
  gardenApi: {
    listMemos,
  },
}));

vi.mock("@halo-dev/components", () => ({
  IconMessage: {
    template: '<span class="icon-message" />',
  },
}));

vi.mock("@number-flow/vue", () => ({
  default: {
    name: "NumberFlow",
    props: ["value", "format"],
    template: '<span class="number-flow">{{ value }}</span>',
  },
}));

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

async function mountWidget(enableAnimation: boolean) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  // Simulate the old MemosManage cache being present before the widget mounts.
  queryClient.setQueryData(["garden-memos"], {
    items: [{}, {}],
    total: 2,
  });

  const wrapper = mount(MemoStatsWidget, {
    props: {
      config: {
        enable_animation: enableAnimation,
      },
    },
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      mocks: { $t: (key: string) => key },
    },
  });

  await flushPromises();
  await nextTick();

  return { wrapper, queryClient };
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  listMemos.mockReset();
  listMemos.mockResolvedValue({
    data: {
      items: [{}],
      total: 42,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("renders the title and an animated memo count", async () => {
  const { wrapper, queryClient } = await mountWidget(true);

  expect(wrapper.text()).toContain(
    "core.dashboard.widgets.presets.memo_stats.title"
  );
  expect(wrapper.find(".icon-message").exists()).toBe(true);
  expect(wrapper.find(".number-flow").text()).toBe("42");
  expect(wrapper.findComponent({ name: "NumberFlow" }).props("format")).toEqual(
    {
      notation: "compact",
    }
  );
  expect(listMemos).toHaveBeenCalledTimes(1);
  expect(queryClient.getQueryData(["widget-garden-memo-count"])).toBe(42);
  expect(queryClient.getQueryData(["garden-memos"])).toEqual({
    items: [{}, {}],
    total: 2,
  });

  wrapper.unmount();
  queryClient.clear();
});

it("renders a plain span memo count when animation is disabled", async () => {
  const { wrapper, queryClient } = await mountWidget(false);

  expect(wrapper.find(".number-flow").exists()).toBe(false);
  expect(wrapper.find(".text-2xl").text()).toBe("42");

  wrapper.unmount();
  queryClient.clear();
});

it("falls back to the memo item length when total is missing", async () => {
  listMemos.mockResolvedValueOnce({
    data: {
      items: [{}, {}, {}],
    },
  });

  const { wrapper, queryClient } = await mountWidget(false);

  expect(wrapper.find(".text-2xl").text()).toBe("3");

  wrapper.unmount();
  queryClient.clear();
});
