import { useEffect } from "react";
import type { Format } from "../formats";
import { useTranslation } from "../i18n";
import { MediaPreview } from "./MediaPreview";

interface MediaModalProps {
  isOpen: boolean;
  onClose: () => void;
  path: string | null;
  format: Format | null;
  title?: string;
}

export function MediaModal({
  isOpen,
  onClose,
  path,
  format,
  title,
}: MediaModalProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !path || !format) return null;

  const modalTitle = title || t("preview");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200">
      <button
        type="button"
        aria-label={t("closeModal")}
        className="absolute inset-0 size-full cursor-default border-none bg-[#1f2366]/55 p-0"
        onClick={onClose}
      />

      {/* ダイアログコンテンツ */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
        tabIndex={-1}
        className="relative z-10 mx-auto flex h-[min(800px,88vh)] w-[min(1040px,92vw)] flex-col overflow-hidden rounded-2xl border border-[#d5dddc] bg-white p-4 shadow-2xl"
      >
        {/* Header */}
        <div className="mb-3 flex shrink-0 items-center justify-between gap-4 border-b border-[#d5dddc] pb-2.5">
          <span className="truncate text-sm font-bold text-[#1f2366]">
            {modalTitle}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-[#ebf4f3] text-sm text-[#1f2366] transition hover:bg-[#d76269] hover:text-white"
            title={t("closeTooltip")}
          >
            ✕
          </button>
        </div>

        {/* Media Preview Area */}
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl bg-[radial-gradient(#d5dddc_1px,transparent_1px)] bg-size-[12px_12px] bg-[#ebf4f3] p-4">
          <div className="relative size-full">
            <MediaPreview path={path} format={format} />
          </div>
        </div>
      </div>
    </div>
  );
}
