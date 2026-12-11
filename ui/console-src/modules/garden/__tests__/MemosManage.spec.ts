import type { AttachmentLike } from "@halo-dev/ui-shared";
/* eslint-disable vue/one-component-per-file -- Test-local stubs keep this integration test isolated. */
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { createI18n } from "vue-i18n";
import MemosManage from "../MemosManage.vue";
import type { GardenMemo } from "../types";

const { listMemos } = vi.hoisted(() => ({
  listMemos: vi.fn(),
}));

vi.mock("../api", () => ({
  gardenApi: {
    listMemos,
    createMemo: vi.fn(),
    updateMemo: vi.fn(),
    deleteMemo: vi.fn(),
  },
}));

vi.mock("@halo-dev/components", async () => {
  const { defineComponent, h } = await import("vue");
  const Slot = defineComponent({
    setup(_, { slots }) {
      return () =>
        h("div", [
          slots.default?.(),
          slots.toolbar?.(),
          slots.header?.(),
          slots.actions?.(),
        ]);
    },
  });
  const Icon = defineComponent({
    setup() {
      return () => h("span", { class: "icon" });
    },
  });
  return {
    Dialog: { warning: vi.fn() },
    IconAddCircle: Icon,
    IconDeleteBin: Icon,
    IconMessage: Icon,
    IconRiPencilFill: Icon,
    IconRefreshLine: Icon,
    Toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
    VButton: defineComponent({
      emits: ["click"],
      setup(_, { emit, slots }) {
        return () =>
          h("button", { onClick: () => emit("click") }, [
            slots.icon?.(),
            slots.default?.(),
          ]);
      },
    }),
    VCard: Slot,
    VEmpty: defineComponent({
      props: {
        title: {
          type: String,
          default: "",
        },
        message: {
          type: String,
          default: "",
        },
      },
      setup(props, { slots }) {
        return () =>
          h("div", { class: "empty" }, [
            h("span", { class: "empty-title" }, props.title),
            slots.actions?.(),
          ]);
      },
    }),
    VLoading: defineComponent({
      setup() {
        return () => h("div", { class: "loading" });
      },
    }),
    VModal: defineComponent({
      setup(_, { slots }) {
        return () => h("div", slots.default?.());
      },
    }),
    VPageHeader: Slot,
    VPageShell: Slot,
    VSpace: Slot,
    VTag: defineComponent({
      setup(_, { slots }) {
        return () => h("span", { class: "tag" }, slots.default?.());
      },
    }),
  };
});

vi.mock("@formkit/core", () => ({
  submitForm: vi.fn(),
}));

vi.mock("~icons/ri/fire-line", () => ({
  default: { template: "<span />" },
}));
vi.mock("~icons/ri/lightbulb-line", () => ({
  default: { template: "<span />" },
}));
vi.mock("~icons/ri/thumb-up-line", () => ({
  default: { template: "<span />" },
}));

const cleanups: (() => void)[] = [];

function memo(name: string, content: string): GardenMemo {
  return {
    metadata: { name },
    spec: {
      content,
      tags: [],
      device: "",
      location: "",
      images: [],
      thumbsUp: 0,
      idea: 0,
      fire: 0,
    },
  };
}

async function mountManage(seedType?: "number" | "object") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  if (seedType === "number") {
    // The widget's old count was a number at this same query key.
    queryClient.setQueryData(["garden-memos"], 1);
  } else if (seedType === "object") {
    queryClient.setQueryData(["garden-memos"], { items: "not-an-array" });
  }
  const wrapper = mount(MemosManage, {
    global: {
      plugins: [
        [VueQueryPlugin, { queryClient }],
        createI18n({
          legacy: false,
          locale: "en",
          messages: {
            en: {
              core: {
                garden: {
                  memos: {
                    title: "Memos",
                    count: "{count} memos",
                    subtitle: "Subtitle",
                  },
                },
              },
            },
          },
        }),
      ],
      stubs: {
        AttachmentSelectorModal: true,
        FormKit: true,
        SubmitButton: true,
      },
    },
  });
  cleanups.push(() => {
    wrapper.unmount();
    queryClient.clear();
  });
  await flushPromises();
  return { wrapper, queryClient };
}

beforeEach(() => {
  listMemos.mockReset();
  listMemos.mockResolvedValue({
    data: { items: [memo("memo-1", "First memo")], total: 1 },
  });
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.restoreAllMocks();
});

describe("MemosManage", () => {
  it("renders without crashing when a number is already cached under its key", async () => {
    const { wrapper } = await mountManage("number");

    // The async queryFn remains cached, so the fixture remains visible.
    expect(wrapper.text()).toContain("1 memos");
    expect(wrapper.text()).toContain("First memo");
  });

  it("renders the empty state when items is empty", async () => {
    listMemos.mockResolvedValue({ data: { items: [], total: 0 } });

    const { wrapper } = await mountManage();

    expect(wrapper.find(".empty").exists()).toBe(true);
    expect(wrapper.text()).toContain("0 memos");
  });

  it("does not crash when items is not an array", async () => {
    const { wrapper } = await mountManage("object");

    expect(wrapper.text()).toContain("1 memos");
    expect(wrapper.text()).toContain("First memo");
    expect(listMemos).toHaveBeenCalledTimes(1);
  });

  it("renders a populated memo list", async () => {
    const { wrapper } = await mountManage();

    expect(wrapper.findAll("article")).toHaveLength(1);
    expect(wrapper.text()).toContain("First memo");
  });

  it("appends selected attachment images without duplicating existing URLs", async () => {
    const { wrapper } = await mountManage();

    const vm = wrapper.vm as unknown as {
      attachmentSelectorVisible: boolean;
      imagesText: string;
      onImagesSelect: (attachments: AttachmentLike[]) => void;
    };

    vm.imagesText = "https://cdn.example.com/a.png";
    vm.attachmentSelectorVisible = true;
    vm.onImagesSelect([
      "https://cdn.example.com/a.png",
      "https://cdn.example.com/b.png",
      { url: "https://cdn.example.com/b.png" },
      {
        metadata: { name: "attachment-c" },
        spec: { displayName: "c", mediaType: "image/png" },
        status: { permalink: "https://cdn.example.com/c.png" },
      } as unknown as AttachmentLike,
    ]);

    expect(vm.imagesText).toBe(
      [
        "https://cdn.example.com/a.png",
        "https://cdn.example.com/b.png",
        "https://cdn.example.com/c.png",
      ].join("\n")
    );
    expect(vm.attachmentSelectorVisible).toBe(false);
  });
});
