import {
  AUDIO_FORMATS,
  IMAGE_FORMATS,
  SUPPORTED_FORMATS,
  VIDEO_FORMATS,
} from "../formats";
import { type Locale, useTranslation } from "../i18n";

export const DOWNLOAD_PAGE_URL =
  "https://apps.microsoft.com/detail/9p26jpjxgn7t?hl=ja-JP&gl=JP";

const formatGroups = [
  { key: "guideFormatGroupImages", formats: IMAGE_FORMATS },
  { key: "guideFormatGroupVideo", formats: VIDEO_FORMATS },
  { key: "guideFormatGroupAudio", formats: AUDIO_FORMATS },
] as const;

const benefitKeys = [
  {
    titleKey: "guideBenefit1Title",
    descriptionKey: "guideBenefit1Description",
  },
  {
    titleKey: "guideBenefit2Title",
    descriptionKey: "guideBenefit2Description",
  },
  {
    titleKey: "guideBenefit3Title",
    descriptionKey: "guideBenefit3Description",
  },
] as const;

export function WebDownloadGuide(_props: { locale?: Locale }) {
  const { t } = useTranslation();

  return (
    <section
      aria-labelledby="about-henkanhakase"
      className="px-10 pb-20 pt-8 max-[980px]:px-5"
    >
      <div className="mx-auto grid w-full max-w-[1190px] gap-8 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div>
          <p className="text-sm font-bold text-[var(--color-primary)]">
            {t("guideLabel")}
          </p>
          <h2
            id="about-henkanhakase"
            className="mt-3 text-2xl font-bold leading-snug text-[var(--color-ink)] md:text-3xl"
          >
            {t("guideTitle")}
          </h2>
          <p className="mt-5 leading-7 text-[var(--color-muted)]">
            {t("guideDescription")}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--color-secondary)] p-7">
          <h3 className="text-xl font-bold text-[var(--color-ink)]">
            {t("guideDownloadTitle")}
          </h3>
          <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
            {t("guideDownloadDescription")}
          </p>
          <a
            href={DOWNLOAD_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--color-primary)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            {t("downloadWindows")}
            <span aria-hidden="true" className="ml-2">
              ↗
            </span>
          </a>
        </div>
      </div>

      <div className="mx-auto mt-16 w-full max-w-[1190px]">
        <h3 className="text-2xl font-bold text-[var(--color-ink)]">
          {t("guideBenefitsTitle")}
        </h3>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {benefitKeys.map((benefit, index) => (
            <div
              key={benefit.titleKey}
              className="rounded-2xl bg-[var(--color-secondary)] p-6"
            >
              <span className="font-['Plus_Jakarta_Sans',sans-serif] text-sm font-bold text-[var(--color-primary)]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h4 className="mt-4 text-lg font-bold text-[var(--color-ink)]">
                {t(benefit.titleKey)}
              </h4>
              <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
                {t(benefit.descriptionKey)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-16 w-full max-w-[1190px] rounded-2xl bg-[var(--color-secondary)] p-7 text-[var(--color-ink)] md:p-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h3 className="text-2xl font-bold md:text-3xl">
              {t("guideFormatsTitle")}
            </h3>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              {t("guideFormatsDescription")}
            </p>
          </div>
          <div className="text-right">
            <span className="font-['Plus_Jakarta_Sans',sans-serif] text-5xl font-bold leading-none text-[var(--color-primary)]">
              {SUPPORTED_FORMATS.length}
            </span>
            <span className="ml-2 text-sm text-[var(--color-muted)]">
              {t("guideFormatsCountLabel")}
            </span>
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {formatGroups.map((group) => (
            <div
              key={group.key}
              className="rounded-xl border border-[var(--color-border)] bg-white p-5"
            >
              <h4 className="font-bold text-[var(--color-ink)]">
                {t(group.key)}
                <span className="ml-2 text-sm font-normal text-[var(--color-muted)]">
                  {group.formats.length}
                </span>
              </h4>
              <ul className="mt-4 flex flex-wrap gap-2">
                {group.formats.map((format) => (
                  <li
                    key={format}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)]"
                  >
                    {format}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-6 text-xs leading-5 text-[var(--color-muted)]">
          {t("guideFormatsNote")}
        </p>

        <a
          href={DOWNLOAD_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--color-primary)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
        >
          {t("downloadWindows")}
          <span aria-hidden="true" className="ml-2">
            ↗
          </span>
        </a>
      </div>
    </section>
  );
}
