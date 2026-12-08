import { useCallback, useState } from "react";

function readStoredValue<T>(key: string, initialValue: T): T {
  if (typeof window === "undefined") {
    return initialValue;
  }

  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? initialValue : (JSON.parse(stored) as T);
  } catch {
    return initialValue;
  }
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): readonly [T, (val: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readStoredValue(key, initialValue));

  const setStoredValue = useCallback(
    (nextValue: T | ((prev: T) => T)) => {
      setValue((previous) => {
        const resolved =
          typeof nextValue === "function"
            ? (nextValue as (prev: T) => T)(previous)
            : nextValue;

        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // Storage can be unavailable in privacy modes; in-memory state still works.
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, setStoredValue] as const;
}
