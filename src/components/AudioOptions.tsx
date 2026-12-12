import type {
  AudioBitrate,
  AudioCompressionOptions,
  AudioFormat,
} from "../formats";
import { isLossyAudioFormat } from "../formats";
import { useTranslation } from "../i18n";

export type AudioOptionsProps = {
  format: AudioFormat;
  options: AudioCompressionOptions;
  onChange: (options: AudioCompressionOptions) => void;
};

export function AudioOptions({ format, options, onChange }: AudioOptionsProps) {
  const { t } = useTranslation();
  const update = <K extends keyof AudioCompressionOptions>(
    key: K,
    value: AudioCompressionOptions[K],
  ) => {
    onChange({
      ...options,
      [key]: value,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 共通オプション：サンプルレート＆チャンネル数 */}
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
          <label
            htmlFor="audio-sample-rate"
            className="text-xs font-semibold text-[var(--color-ink)]"
          >
            {t("sampleRate")}
          </label>
          <select
            id="audio-sample-rate"
            value={options.sampleRate}
            onChange={(e) => update("sampleRate", Number(e.target.value))}
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value={0}>{t("auto")}</option>
            <option value={22050}>22.05 kHz</option>
            <option value={44100}>44.1 kHz</option>
            <option value={48000}>48 kHz</option>
            <option value={96000}>{t("hiRes")}</option>
          </select>
        </div>

        <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
          <label
            htmlFor="audio-channels"
            className="text-xs font-semibold text-[var(--color-ink)]"
          >
            {t("channels")}
          </label>
          <select
            id="audio-channels"
            value={options.channels}
            onChange={(e) => update("channels", Number(e.target.value))}
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value={0}>{t("auto")}</option>
            <option value={1}>{t("mono", { value: 1 })}</option>
            <option value={2}>{t("stereo", { value: 2 })}</option>
          </select>
        </div>
      </div>

      <div className="h-px w-full bg-[var(--color-border)]" />

      {/* フォーマット特有のオプション */}
      <div className="flex flex-wrap items-center gap-6">
        {(format === "WAV" || format === "AIFF") && (
          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <label
              htmlFor="audio-bit-depth"
              className="text-xs font-semibold text-[var(--color-ink)]"
            >
              {t("bitDepth")}
            </label>
            <select
              id="audio-bit-depth"
              value={options.pcmBitDepth}
              onChange={(e) =>
                update("pcmBitDepth", Number(e.target.value) as 16 | 24 | 32)
              }
              className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            >
              <option value={16}>{t("cdStandard")}</option>
              <option value={24}>
                {t("rangeHighQuality", { value: "24 bit" })}
              </option>
              <option value={32}>32 bit (Float)</option>
            </select>
          </div>
        )}

        {format === "FLAC" && (
          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="flac-compression"
                className="font-semibold text-[var(--color-ink)]"
              >
                {t("flacCompression")}
              </label>
              <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                {options.flacCompressionLevel}
              </span>
            </div>
            <input
              type="range"
              id="flac-compression"
              min="0"
              max="12"
              value={options.flacCompressionLevel}
              onChange={(e) =>
                update(
                  "flacCompressionLevel",
                  Number.parseInt(e.target.value, 10),
                )
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
              <span>{t("fast")}</span>
              <span>{t("highCompression12")}</span>
            </div>
          </div>
        )}

        {format === "OGG" && (
          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="vorbis-quality"
                className="font-semibold text-[var(--color-ink)]"
              >
                {t("vorbisQuality")}
              </label>
              <span className="rounded-md border border-[var(--color-border)] bg-white px-2 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-[var(--color-primary)]">
                {options.vorbisQuality}
              </span>
            </div>
            <input
              type="range"
              id="vorbis-quality"
              min="-1"
              max="10"
              step="1"
              value={options.vorbisQuality}
              onChange={(e) =>
                update("vorbisQuality", Number.parseInt(e.target.value, 10))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--color-border)] accent-[var(--color-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--color-muted)]">
              <span>{t("rangeLowQuality", { value: -1 })}</span>
              <span>{t("rangeHighQuality", { value: 10 })}</span>
            </div>
          </div>
        )}

        {isLossyAudioFormat(format) && format !== "OGG" && (
          <div className="flex min-w-55 flex-1 max-w-sm flex-col gap-1.5">
            <label
              htmlFor="audio-bitrate"
              className="text-xs font-semibold text-[var(--color-ink)]"
            >
              {t("bitrate")}
            </label>
            <select
              id="audio-bitrate"
              value={options.bitrate}
              onChange={(e) =>
                update("bitrate", e.target.value as AudioBitrate)
              }
              className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            >
              <option value="64k">64 kbps ({t("voiceLight")})</option>
              <option value="96k">96 kbps</option>
              <option value="128k">128 kbps ({t("standardQuality")})</option>
              <option value="160k">160 kbps</option>
              <option value="192k">192 kbps ({t("highQuality")})</option>
              <option value="256k">256 kbps</option>
              <option value="320k">320 kbps ({t("bestQuality")})</option>
            </select>
            <span className="text-[10px] text-[var(--color-muted)]">
              {t("bitrateHint")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
