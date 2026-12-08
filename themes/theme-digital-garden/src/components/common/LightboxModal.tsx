import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export interface LightboxModalProps {
  readonly images: readonly string[];
  readonly initialIndex: number;
  readonly onClose: () => void;
}

export function LightboxModal({ images, initialIndex, onClose }: LightboxModalProps) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, images.length - 1))),
  );

  const previous = useCallback(
    () => setIndex((current) => (current - 1 + images.length) % images.length),
    [images.length],
  );
  const next = useCallback(
    () => setIndex((current) => (current + 1) % images.length),
    [images.length],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "ArrowLeft" && images.length > 1) {
        previous();
      } else if (event.key === "ArrowRight" && images.length > 1) {
        next();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [images.length, next, onClose, previous]);

  if (images.length === 0) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/90 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="关闭预览"
        onClick={onClose}
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-white/10"
      >
        <X size={18} />
      </button>
      {images.length > 1 && (
        <button
          type="button"
          aria-label="上一张"
          onClick={(event) => {
            event.stopPropagation();
            previous();
          }}
          className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-white/10 sm:left-8"
        >
          <ChevronLeft size={22} />
        </button>
      )}
      <figure
        className="flex max-h-full max-w-6xl flex-col items-center gap-3"
        onClick={(event) => event.stopPropagation()}
      >
        <img
          src={images[index]}
          alt={`图片 ${index + 1}`}
          className="max-h-[82vh] max-w-full rounded-lg object-contain shadow-2xl"
        />
        <figcaption className="font-mono text-xs tabular-nums text-white/60">
          {index + 1} / {images.length}
        </figcaption>
      </figure>
      {images.length > 1 && (
        <button
          type="button"
          aria-label="下一张"
          onClick={(event) => {
            event.stopPropagation();
            next();
          }}
          className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-white/10 sm:right-8"
        >
          <ChevronRight size={22} />
        </button>
      )}
    </div>
  );
}

export default LightboxModal;
