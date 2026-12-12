import { useTranslation } from "../i18n";
import {
  isValidPageRange,
  type PdfRenderDpi,
  type PdfToImageOptions as PdfToImageOptionsValue,
} from "../utils/pdfRenderer";

interface PdfToImageOptionsProps {
  options: PdfToImageOptionsValue;
  onChange: (options: PdfToImageOptionsValue) => void;
}

const DPI_CHOICES: PdfRenderDpi[] = [72, 150, 300, 600];

export function PdfToImageOptions({
  options,
  onChange,
}: PdfToImageOptionsProps) {
  const { t } = useTranslation();
  const pageRangeValid = isValidPageRange(options.pageRange);

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-xs font-bold text-[var(--color-ink)]">
        {t("pdfInputSettings")}
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfInputDpi")}</span>
          <select
            value={options.dpi}
            onChange={(event) =>
              onChange({
                ...options,
                dpi: Number(event.target.value) as PdfRenderDpi,
              })
            }
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            {DPI_CHOICES.map((dpi) => (
              <option key={dpi} value={dpi}>
                {t(`pdfInputDpi${dpi}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfInputPageRange")}</span>
          <input
            type="text"
            inputMode="numeric"
            value={options.pageRange}
            placeholder={t("pdfInputPageRangePlaceholder")}
            aria-invalid={!pageRangeValid}
            onChange={(event) =>
              onChange({ ...options, pageRange: event.target.value })
            }
            className={`rounded-lg border bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)] ${
              pageRangeValid
                ? "border-[var(--color-border)]"
                : "border-[var(--color-danger)]"
            }`}
          />
          {!pageRangeValid && (
            <span className="text-[11px] text-[var(--color-danger)]">
              {t("pdfInputPageRangeInvalid")}
            </span>
          )}
        </label>
      </div>

      <p className="text-[11px] leading-5 text-[var(--color-muted)]">
        {t("pdfInputHint")}
      </p>
    </section>
  );
}
