import { useEffect } from "react";
import { useTranslation } from "../i18n";

interface LicenseViewerProps {
  title: string;
  text: string;
  onClose: () => void;
}

export function LicenseViewer({ title, text, onClose }: LicenseViewerProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-5 backdrop-blur-xs"
    >
      <section className="flex max-h-[min(800px,calc(100vh-40px))] w-[min(960px,100%)] flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--color-border)] bg-[var(--color-secondary)] px-5 py-3.5">
          <h2 className="truncate text-sm font-bold text-[var(--color-ink)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-lg bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--color-primary-hover)]"
          >
            {t("close")}
          </button>
        </header>
        <pre className="overflow-auto whitespace-pre-wrap bg-white p-5 text-left text-xs leading-6 text-[var(--color-ink)]">
          {text}
        </pre>
      </section>
    </div>
  );
}
