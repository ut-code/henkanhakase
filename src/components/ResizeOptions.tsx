import { useEffect, useState } from "react";
import type { MediaDimensions } from "../formats";
import { useTranslation } from "../i18n";

type ResizeOptionsProps = {
  dimensions: MediaDimensions | null;
  aspectRatioLocked: boolean;
  antiAliasing: boolean;
  width: number;
  height: number;
  resizeFitMode: "stretch" | "contain" | "cover";
  isLoading: boolean;
  error: string | null;
  onAspectRatioLockedChange: (locked: boolean) => void;
  onAntiAliasingChange: (enabled: boolean) => void;
  onWidthChange: (width: number) => void;
  onHeightChange: (height: number) => void;
  onResizeFitModeChange: (mode: "stretch" | "contain" | "cover") => void;
};

export function ResizeOptions({
  dimensions,
  aspectRatioLocked,
  antiAliasing,
  width,
  height,
  resizeFitMode,
  isLoading,
  error,
  onAspectRatioLockedChange,
  onAntiAliasingChange,
  onWidthChange,
  onHeightChange,
  onResizeFitModeChange,
}: ResizeOptionsProps) {
  const { t } = useTranslation();
  const [widthInput, setWidthInput] = useState(String(width));
  const [heightInput, setHeightInput] = useState(String(height));

  useEffect(() => {
    setWidthInput(String(width));
  }, [width]);

  useEffect(() => {
    setHeightInput(String(height));
  }, [height]);

  const commitWidth = () => {
    onWidthChange(Number(widthInput));
    setWidthInput(String(width));
  };

  const commitHeight = () => {
    onHeightChange(Number(heightInput));
    setHeightInput(String(height));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[var(--color-ink)]">
          {t("outputSize")}
        </span>

        <span className="text-[11px] text-[var(--color-muted)]">
          {isLoading
            ? t("sourceSizeLoading")
            : dimensions
              ? t("sourceSize", dimensions)
              : t("sourceSizeUnavailable")}
        </span>
      </div>

      {error && (
        <p className="m-0 text-[11px] text-[var(--color-danger)]">{error}</p>
      )}

      {dimensions && (
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex min-w-35 flex-col gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
            {t("width")}
            <input
              type="number"
              min={1}
              max={16384}
              value={widthInput}
              onChange={(event) => setWidthInput(event.target.value)}
              onBlur={commitWidth}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-normal text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            />
          </label>

          <span className="pb-2 text-xs font-semibold text-[var(--color-muted)]">
            ×
          </span>

          <label className="flex min-w-35 flex-col gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
            {t("height")}
            <input
              type="number"
              min={1}
              max={16384}
              value={heightInput}
              onChange={(event) => setHeightInput(event.target.value)}
              onBlur={commitHeight}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-normal text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={aspectRatioLocked}
              onChange={(event) =>
                onAspectRatioLockedChange(event.target.checked)
              }
              className="size-4 cursor-pointer accent-[var(--color-primary)]"
            />
            {t("lockAspect")}
          </label>

          <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={antiAliasing}
              onChange={(event) => onAntiAliasingChange(event.target.checked)}
              className="size-4 cursor-pointer accent-[var(--color-primary)]"
            />
            {t("antiAliasing")}
          </label>
        </div>
      )}

      <label className="flex max-w-80 flex-col gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
        <select
          value={resizeFitMode}
          onChange={(event) =>
            onResizeFitModeChange(
              event.target.value as "stretch" | "contain" | "cover",
            )
          }
          className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-normal text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
        >
          <option value="stretch">{t("resizeStretch")}</option>
          <option value="contain">{t("resizeContain")}</option>
          <option value="cover">{t("resizeCover")}</option>
        </select>
      </label>
    </div>
  );
}
