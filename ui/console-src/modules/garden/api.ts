import { axiosInstance } from "@halo-dev/api-client";
import type { AxiosResponse } from "axios";
import type {
  GardenBookmark,
  GardenBookmarkList,
  GardenMemo,
  GardenMemoList,
  GardenProfile,
} from "./types";

const GARDEN_CONSOLE_API = "/apis/api.console.halo.run/v1alpha1/garden";

export const gardenApi = {
  listMemos(): Promise<AxiosResponse<GardenMemoList>> {
    return axiosInstance.get<GardenMemoList>(`${GARDEN_CONSOLE_API}/memos`);
  },
  createMemo(memo: GardenMemo): Promise<AxiosResponse<GardenMemo>> {
    return axiosInstance.post<GardenMemo>(`${GARDEN_CONSOLE_API}/memos`, memo);
  },
  updateMemo(
    name: string,
    memo: GardenMemo
  ): Promise<AxiosResponse<GardenMemo>> {
    return axiosInstance.put<GardenMemo>(
      `${GARDEN_CONSOLE_API}/memos/${encodeURIComponent(name)}`,
      memo
    );
  },
  deleteMemo(name: string): Promise<AxiosResponse<GardenMemo>> {
    return axiosInstance.delete<GardenMemo>(
      `${GARDEN_CONSOLE_API}/memos/${encodeURIComponent(name)}`
    );
  },
  listBookmarks(): Promise<AxiosResponse<GardenBookmarkList>> {
    return axiosInstance.get<GardenBookmarkList>(
      `${GARDEN_CONSOLE_API}/bookmarks`
    );
  },
  createBookmark(
    bookmark: GardenBookmark
  ): Promise<AxiosResponse<GardenBookmark>> {
    return axiosInstance.post<GardenBookmark>(
      `${GARDEN_CONSOLE_API}/bookmarks`,
      bookmark
    );
  },
  updateBookmark(
    name: string,
    bookmark: GardenBookmark
  ): Promise<AxiosResponse<GardenBookmark>> {
    return axiosInstance.put<GardenBookmark>(
      `${GARDEN_CONSOLE_API}/bookmarks/${encodeURIComponent(name)}`,
      bookmark
    );
  },
  deleteBookmark(name: string): Promise<AxiosResponse<GardenBookmark>> {
    return axiosInstance.delete<GardenBookmark>(
      `${GARDEN_CONSOLE_API}/bookmarks/${encodeURIComponent(name)}`
    );
  },
  getProfile(): Promise<AxiosResponse<GardenProfile>> {
    return axiosInstance.get<GardenProfile>(`${GARDEN_CONSOLE_API}/profile`);
  },
  saveProfile(profile: GardenProfile): Promise<AxiosResponse<GardenProfile>> {
    return axiosInstance.put<GardenProfile>(
      `${GARDEN_CONSOLE_API}/profile`,
      profile
    );
  },
};
