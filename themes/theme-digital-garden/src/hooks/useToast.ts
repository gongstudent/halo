import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastMessage } from "../types/garden";

export function useToast(): {
  toasts: readonly ToastMessage[];
  showToast: (text: string) => void;
} {
  const [toasts, setToasts] = useState<readonly ToastMessage[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const showToast = useCallback((text: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setToasts([{ id: `${Date.now()}-${Math.random()}`, text }]);
    timerRef.current = window.setTimeout(() => {
      setToasts([]);
      timerRef.current = null;
    }, 2400);
  }, []);

  return { toasts, showToast };
}
