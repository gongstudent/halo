import { useState } from "react";
import { useLocalStorage } from "../../hooks/useLocalStorage";

export type ReactionEmoji = "👍" | "💡" | "🔥";

export const REACTION_EMOJIS: readonly ReactionEmoji[] = ["👍", "💡", "🔥"];

const STORAGE_KEY = "garden:memos:reactions";
const SERVER_REACTED_KEY = "garden:memos:reacted";

/**
 * Persists per-memo reaction state in localStorage.
 *
 * Two stores are kept:
 * - `deltas`: offline-only visual offsets. Each (memo, emoji) toggles strictly
 *   between 0 and 1 so a visitor can never inflate a counter by spamming clicks.
 * - `serverReacted`: whether the current visitor has an active reaction on the
 *   backend. `true` means reacted, `false` means explicitly cancelled (so a
 *   cancelled state is remembered across reloads), absent means never reacted.
 *
 * When the backend acknowledged a reaction the server count is authoritative and
 * `deltas` must not be added on top of it.
 */
export function useMemoReactions() {
  const [deltas, setDeltas] = useLocalStorage<Record<string, Record<string, number>>>(
    STORAGE_KEY,
    {},
  );
  const [serverReacted, setServerReactedStore] = useLocalStorage<
    Record<string, Record<string, boolean>>
  >(SERVER_REACTED_KEY, {});

  const deltaFor = (memoId: string, emoji: ReactionEmoji): number =>
    deltas[memoId]?.[emoji] ?? 0;

  const hasReacted = (memoId: string, emoji: ReactionEmoji): boolean =>
    Boolean(serverReacted[memoId]?.[emoji]) || deltaFor(memoId, emoji) > 0;

  /** Remove a stale offline delta for one (memo, emoji) pair. */
  const clearDelta = (memoId: string, emoji: ReactionEmoji): void => {
    setDeltas((prev) => {
      const memoDeltas = prev[memoId];
      if (memoDeltas === undefined || !(emoji in memoDeltas)) {
        return prev;
      }
      const nextMemoDeltas = { ...memoDeltas };
      delete nextMemoDeltas[emoji];
      return { ...prev, [memoId]: nextMemoDeltas };
    });
  };

  /**
   * Record the backend-acknowledged reaction state for one (memo, emoji) pair.
   * `active = false` marks the reaction as cancelled so the visitor stays
   * "not reacted" until they explicitly react again.
   */
  const setServerReacted = (
    memoId: string,
    emoji: ReactionEmoji,
    active: boolean,
  ): void => {
    setServerReactedStore((prev) => ({
      ...prev,
      [memoId]: { ...(prev[memoId] ?? {}), [emoji]: active },
    }));
    // The server count is authoritative; drop any offline-only offset.
    clearDelta(memoId, emoji);
  };

  const markServerReacted = (memoId: string, emoji: ReactionEmoji): void =>
    setServerReacted(memoId, emoji, true);

  const clearServerReacted = (memoId: string, emoji: ReactionEmoji): void =>
    setServerReacted(memoId, emoji, false);

  /**
   * Offline-only toggle: flips one (memo, emoji) pair between 0 and 1.
   * Returns whether the pair is now reacted.
   */
  const toggle = (memoId: string, emoji: ReactionEmoji): boolean => {
    const nextValue = deltaFor(memoId, emoji) > 0 ? 0 : 1;
    setDeltas((prev) => ({
      ...prev,
      [memoId]: { ...(prev[memoId] ?? {}), [emoji]: nextValue },
    }));
    return nextValue > 0;
  };

  return {
    deltaFor,
    hasReacted,
    setServerReacted,
    markServerReacted,
    clearServerReacted,
    toggle,
  };
}

/** Small per-card pop animation hook for the reaction pill. */
export function usePopScale() {
  const [popping, setPopping] = useState<ReactionEmoji | null>(null);

  const trigger = (emoji: ReactionEmoji): void => {
    setPopping(emoji);
    window.setTimeout(() => setPopping(null), 350);
  };

  return { popping, trigger };
}
