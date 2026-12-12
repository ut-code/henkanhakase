import {
  type Format,
  type ImageFormat,
  VIDEO_FORMATS,
  type VideoFormat,
} from "../formats";
import { useTranslation } from "../i18n";

export type ImageOptionsProps = {
  format: ImageFormat;
  sourceFormat: Format | null;
  pngCompressionLevel: number;
  onPngCompressionLevelChange: (value: number) => void;
  jpegQV: number;
  onJpegQVChange: (value: number) => void;
  webpQV: number;
  onWebpQVChange: (value: number) => void;
  avifQuality?: number;
  onAvifQualityChange?: (value: number) => void;
  avifSpeed?: number;
  onAvifSpeedChange?: (value: number) => void;
  gifFPS: number;
  onGifFPSChange: (value: number) => void;
  gifMaxColors: number;
  onGifMaxColorsChange: (value: number) => void;
  bmpBitDepth?: number;
  onBmpBitDepthChange?: (value: number) => void;
  bmpCompression?: boolean;
  onBmpCompressionChange?: (value: boolean) => void;
  icoSizes?: number[];
  onIcoSizesChange?: (sizes: number[]) => void;
  icoFitMode?: "pad" | "square";
  onIcoFitModeChange?: (mode: "pad" | "square") => void;
};

const ICO_AVAILABLE_SIZES = [32, 64, 128, 256];

export function ImageOptions({
  format,
  sourceFormat,
  pngCompressionLevel,
  onPngCompressionLevelChange,
  jpegQV,
  onJpegQVChange,
  webpQV,
  onWebpQVChange,
  avifQuality = 23,
  onAvifQualityChange,
  avifSpeed = 6,
  onAvifSpeedChange,
  gifFPS,
  onGifFPSChange,
  gifMaxColors,
  onGifMaxColorsChange,
  bmpBitDepth = 24,
  onBmpBitDepthChange,
  bmpCompression = false,
  onBmpCompressionChange,
  icoSizes = [64, 256],
  onIcoSizesChange,
  icoFitMode = "pad",
  onIcoFitModeChange,
}: ImageOptionsProps) {
  const { t } = useTranslation();

  const toggleIcoSize = (size: number) => {
    if (!onIcoSizesChange) return;
    if (icoSizes.includes(size)) {
      if (icoSizes.length > 1) {
        onIcoSizesChange(icoSizes.filter((s) => s !== size));
      }
    } else {
      onIcoSizesChange([...icoSizes, size].sort((a, b) => a - b));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-6">
      {format === "PNG" && (
        <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="png-compression"
              className="font-semibold text-[var(--color-ink)]"
            >
              {t("pngCompression")}
            </label>
            <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
              {pngCompressionLevel}
            </span>
          </div>
          <input
            type="range"
            id="png-compression"
            min="0"
            max="9"
            value={pngCompressionLevel}
            onChange={(e) =>
              onPngCompressionLevelChange(Number.parseInt(e.target.value, 10))
            }
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
          />
          <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
            <span>0({t("lowCompression")})</span>
            <span>9({t("highCompression")})</span>
          </div>
        </div>
      )}

      {format === "JPEG" && (
        <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="jpeg-quality"
              className="font-semibold text-[var(--color-ink)]"
            >
              {t("jpegCompression")}
            </label>
            <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
              {jpegQV}
            </span>
          </div>
          <input
            type="range"
            id="jpeg-quality"
            min="1"
            max="31"
            value={jpegQV}
            onChange={(e) =>
              onJpegQVChange(Number.parseInt(e.target.value, 10))
            }
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
          />
          <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
            <span>{t("rangeHighQuality", { value: 1 })}</span>
            <span>{t("rangeLowQuality", { value: 31 })}</span>
          </div>
        </div>
      )}

      {format === "WebP" && (
        <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="webp-quality"
              className="font-semibold text-[var(--color-ink)]"
            >
              {t("webpQuality")}
            </label>
            <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
              {webpQV}
            </span>
          </div>
          <input
            type="range"
            id="webp-quality"
            min="1"
            max="100"
            value={webpQV}
            onChange={(e) =>
              onWebpQVChange(Number.parseInt(e.target.value, 10))
            }
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
          />
          <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
            <span>{t("rangeLowQuality", { value: 1 })}</span>
            <span>{t("rangeHighQuality", { value: 100 })}</span>
          </div>
        </div>
      )}

      {format === "AVIF" && (
        <>
          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="avif-quality"
                className="font-semibold text-[var(--color-ink)]"
              >
                {t("avifQuality")}
              </label>
              <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                {avifQuality}
              </span>
            </div>
            <input
              type="range"
              id="avif-quality"
              min="0"
              max="63"
              value={avifQuality}
              onChange={(e) =>
                onAvifQualityChange?.(Number.parseInt(e.target.value, 10))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
              <span>{t("rangeHighQuality", { value: 0 })}</span>
              <span>{t("rangeLowQuality", { value: 63 })}</span>
            </div>
          </div>

          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="avif-speed"
                className="font-semibold text-[var(--color-ink)]"
              >
                {t("avifSpeed")}
              </label>
              <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                {avifSpeed}
              </span>
            </div>
            <input
              type="range"
              id="avif-speed"
              min="0"
              max="8"
              value={avifSpeed}
              onChange={(e) =>
                onAvifSpeedChange?.(Number.parseInt(e.target.value, 10))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
              <span>0 ({t("highCompression")})</span>
              <span>8 ({t("lowCompression")})</span>
            </div>
          </div>
        </>
      )}

      {format === "BMP" && (
        <>
          <div className="flex min-w-45 flex-1 max-w-xs flex-col gap-1.5">
            <label
              htmlFor="bmp-bit-depth"
              className="text-xs font-semibold text-[var(--color-ink)]"
            >
              {t("bitDepth")}
            </label>
            <select
              id="bmp-bit-depth"
              value={bmpBitDepth}
              onChange={(e) =>
                onBmpBitDepthChange?.(Number.parseInt(e.target.value, 10))
              }
              className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            >
              <option value={1}>1 bit</option>
              <option value={8}>
                8 bit ({t("colorCount", { value: 256 })})
              </option>
              <option value={16}>16 bit</option>
              <option value={24}>24 bit</option>
              <option value={32}>32 bit (Alpha)</option>
            </select>
          </div>

          <div className="flex min-w-45 flex-1 max-w-xs flex-col justify-center gap-1.5">
            <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={bmpCompression}
                onChange={(e) => onBmpCompressionChange?.(e.target.checked)}
                className="size-4 cursor-pointer rounded border-[var(--color-border)] accent-[var(--color-primary)]"
              />
              {t("enableRleCompression")}
            </label>
          </div>
        </>
      )}

      {format === "ICO" && (
        <div className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              {t("outputSize")}
            </span>
            <div className="flex flex-wrap gap-2">
              {ICO_AVAILABLE_SIZES.map((size) => {
                const checked = icoSizes.includes(size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => toggleIcoSize(size)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      checked
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                        : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:bg-[var(--color-accent-soft)]"
                    }`}
                  >
                    {size}x{size}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              {t("details")}
            </span>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-ink)]">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="icoFitMode"
                  value="pad"
                  checked={icoFitMode === "pad"}
                  onChange={() => onIcoFitModeChange?.("pad")}
                  className="cursor-pointer accent-[var(--color-primary)]"
                />
                {t("keepRatioPadding")}
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="icoFitMode"
                  value="square"
                  checked={icoFitMode === "square"}
                  onChange={() => onIcoFitModeChange?.("square")}
                  className="cursor-pointer accent-[var(--color-primary)]"
                />
                {t("stretchToSquare")}
              </label>
            </div>
          </div>
        </div>
      )}

      {format === "GIF" && (
        <>
          {(sourceFormat === "GIF" ||
            VIDEO_FORMATS.includes(sourceFormat as VideoFormat)) && (
            <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="gif-fps"
                  className="font-semibold text-[var(--color-ink)]"
                >
                  {t("fps")}
                </label>
                <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                  {gifFPS} fps
                </span>
              </div>
              <input
                type="range"
                id="gif-fps"
                min="1"
                max="120"
                value={gifFPS}
                onChange={(e) =>
                  onGifFPSChange(Number.parseInt(e.target.value, 10))
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
              />
              <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
                <span>1 fps</span>
                <span>120 fps</span>
              </div>
            </div>
          )}

          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="gif-max-colors"
                className="font-semibold text-[var(--color-ink)]"
              >
                {t("colors")}
              </label>
              <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                {t("colorCount", { value: gifMaxColors })}
              </span>
            </div>
            <input
              type="range"
              id="gif-max-colors"
              min="2"
              max="256"
              value={gifMaxColors}
              onChange={(e) =>
                onGifMaxColorsChange(Number.parseInt(e.target.value, 10))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
              <span>{t("colorCount", { value: 2 })}</span>
              <span>{t("colorCount", { value: 256 })}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
