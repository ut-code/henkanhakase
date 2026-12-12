import { useTranslation } from "../i18n";
import type { PdfConversionOptions } from "../utils/pdfConverter";

interface PdfOptionsProps {
  options: PdfConversionOptions;
  onChange: (options: PdfConversionOptions) => void;
}

export function PdfOptions({ options, onChange }: PdfOptionsProps) {
  const { t } = useTranslation();

  const update = <K extends keyof PdfConversionOptions>(
    key: K,
    value: PdfConversionOptions[K],
  ) => {
    onChange({ ...options, [key]: value });
  };

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-xs font-bold text-[var(--color-ink)]">
        {t("pdfSettings")}
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfPageSize")}</span>
          <select
            value={options.pageSize}
            onChange={(event) =>
              update(
                "pageSize",
                event.target.value as PdfConversionOptions["pageSize"],
              )
            }
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value="a3">A3</option>
            <option value="a4">A4</option>
            <option value="a5">A5</option>
            <option value="letter">Letter</option>
            <option value="legal">Legal</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfOrientation")}</span>
          <select
            value={options.orientation}
            onChange={(event) =>
              update(
                "orientation",
                event.target.value as PdfConversionOptions["orientation"],
              )
            }
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value="auto">{t("pdfOrientationAuto")}</option>
            <option value="portrait">{t("pdfOrientationPortrait")}</option>
            <option value="landscape">{t("pdfOrientationLandscape")}</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfMargin")}</span>
          <select
            value={options.marginMm}
            onChange={(event) => update("marginMm", Number(event.target.value))}
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value={0}>{t("pdfMarginNone")}</option>
            <option value={5}>5 mm</option>
            <option value={10}>10 mm</option>
            <option value={15}>15 mm</option>
            <option value={20}>20 mm</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[var(--color-ink)]">
          <span className="font-semibold">{t("pdfFitMode")}</span>
          <select
            value={options.fitMode}
            onChange={(event) =>
              update(
                "fitMode",
                event.target.value as PdfConversionOptions["fitMode"],
              )
            }
            className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
          >
            <option value="contain">{t("pdfFitContain")}</option>
            <option value="fill">{t("pdfFitFill")}</option>
          </select>
        </label>
      </div>

      <p className="text-[11px] leading-5 text-[var(--color-muted)]">
        {t("pdfHint")}
      </p>
    </section>
  );
}
