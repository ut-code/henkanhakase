import { useTranslation } from "../i18n";

export function ConversionProgress({ progress }: { progress: number | null }) {
  const { t } = useTranslation();
  const determinate = progress !== null;

  return (
    <div
      className="mt-3 w-full text-center text-xs text-[#757a79]"
      aria-live="polite"
    >
      <div className="h-1.5 overflow-hidden rounded-full bg-[#d5dddc]">
        <div
          className={
            determinate
              ? "h-full bg-[#5d75f6] transition-[width] duration-200"
              : "h-full w-1/2 animate-[pulse_1s_infinite_alternate] bg-[#5d75f6]"
          }
          style={determinate ? { width: `${progress}%` } : undefined}
        />
      </div>
      <span className="mt-1.5 block font-medium">
        {determinate
          ? t("progressPercent", { progress })
          : t("progressWorking")}
      </span>
    </div>
  );
}
