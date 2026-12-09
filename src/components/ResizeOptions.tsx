import { useEffect, useState } from "react";
import type { MediaDimensions } from "../formats";
import { useTranslation } from "../i18n";

type ResizeOptionsProps = {
  dimensions: MediaDimensions | null;
  aspectRatioLocked: boolean;
  antiAliasing: boolean;
  width: number;
  height: number;
  isLoading: boolean;
  error: string | null;
  onAspectRatioLockedChange: (locked: boolean) => void;
  onAntiAliasingChange: (enabled: boolean) => void;
  onWidthChange: (width: number) => void;
  onHeightChange: (height: number) => void;
};

export function ResizeOptions({
  dimensions,
  aspectRatioLocked,
  antiAliasing,
  width,
  height,
  isLoading,
  error,
  onAspectRatioLockedChange,
  onAntiAliasingChange,
  onWidthChange,
  onHeightChange,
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
        <span className="text-xs font-semibold text-[#1f2366]">
          {t("outputSize")}
        </span>

        <span className="text-[11px] text-[#757a79]">
          {isLoading
            ? t("sourceSizeLoading")
            : dimensions
              ? t("sourceSize", dimensions)
              : t("sourceSizeUnavailable")}
        </span>
      </div>

      {error && <p className="m-0 text-[11px] text-[#d76269]">{error}</p>}

      {dimensions && (
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex min-w-35 flex-col gap-1.5 text-xs font-semibold text-[#1f2366]">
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
              className="rounded-lg border border-[#d5dddc] bg-white px-3 py-2 text-xs font-normal text-[#1f2366] outline-none transition hover:border-[#5d75f6] focus:border-[#5d75f6]"
            />
          </label>

          <span className="pb-2 text-xs font-semibold text-[#757a79]">×</span>

          <label className="flex min-w-35 flex-col gap-1.5 text-xs font-semibold text-[#1f2366]">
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
              className="rounded-lg border border-[#d5dddc] bg-white px-3 py-2 text-xs font-normal text-[#1f2366] outline-none transition hover:border-[#5d75f6] focus:border-[#5d75f6]"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs text-[#1f2366]">
            <input
              type="checkbox"
              checked={aspectRatioLocked}
              onChange={(event) =>
                onAspectRatioLockedChange(event.target.checked)
              }
              className="size-4 cursor-pointer accent-[#5d75f6]"
            />
            {t("lockAspect")}
          </label>

          <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs text-[#1f2366]">
            <input
              type="checkbox"
              checked={antiAliasing}
              onChange={(event) => onAntiAliasingChange(event.target.checked)}
              className="size-4 cursor-pointer accent-[#5d75f6]"
            />
            {t("antiAliasing")}
          </label>
        </div>
      )}
    </div>
  );
}
