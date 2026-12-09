import type { ToastMessage } from "../../types/garden";

export interface ToastHostProps {
  readonly toasts: readonly ToastMessage[];
}

export function ToastHost({ toasts }: ToastHostProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[110] flex justify-center px-4 md:bottom-8">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="rounded-full border border-black/[0.08] bg-zinc-900/90 px-4 py-2 text-xs text-white shadow-xl shadow-black/10 backdrop-blur-md dark:border-white/[0.1] dark:bg-zinc-100/95 dark:text-zinc-900"
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
}

export default ToastHost;
