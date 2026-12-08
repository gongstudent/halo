import { useState } from "react";
import { useLocalStorage } from "../../hooks/useLocalStorage";

export type ReactionEmoji = "👍" | "💡" | "🔥";

export const REACTION_EMOJIS: readonly ReactionEmoji[] = ["👍", "💡", "🔥"];

const STORAGE_KEY = "garden:memos:reactions";
const SERVER_REACTED_KEY = "garden:memos:reacted";

/**
 * Persists per-memo reaction deltas in localStorage when running offline,
 * or highlights server-acknowledged reactions without double counting.
 */
export function useMemoReactions() {
  const [deltas, setDeltas] = useLocalStorage<Record<string, Record<string, number>>>(
    STORAGE_KEY,
    {},
  );
  const [serverReacted, setServerReacted] = useLocalStorage<
    Record<string, Record<string, boolean>>
  >(SERVER_REACTED_KEY, {});

  const deltaFor = (memoId: string, emoji: ReactionEmoji): number =>
    deltas[memoId]?.[emoji] ?? 0;

  const hasReacted = (memoId: string, emoji: ReactionEmoji): boolean =>
    Boolean(serverReacted[memoId]?.[emoji]) || deltaFor(memoId, emoji) > 0;

  const markServerReacted = (memoId: string, emoji: ReactionEmoji): void => {
    setServerReacted((prev) => ({
      ...prev,
      [memoId]: { ...(prev[memoId] ?? {}), [emoji]: true },
    }));
  };

  const toggle = (memoId: string, emoji: ReactionEmoji): boolean => {
    const current = deltaFor(memoId, emoji);
    const nextValue = current > 0 ? 0 : 1;
    setDeltas((prev) => ({
      ...prev,
      [memoId]: { ...(prev[memoId] ?? {}), [emoji]: nextValue },
    }));
    return nextValue > 0;
  };

  return { deltaFor, hasReacted, markServerReacted, toggle };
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
