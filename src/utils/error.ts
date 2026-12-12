import type { Translation } from "../i18n";

export function apiErrorMessage(error: unknown, t: Translation): string {
  const value = typeof error === "string" ? tryParseError(error) : error;
  const code =
    typeof value === "string"
      ? value
      : typeof value === "object" && value !== null && "code" in value
        ? (value as { code: unknown }).code
        : null;
  const errorKeys = {
    conversion_cancelled: "error_conversion_cancelled",
    invalid_options: "error_invalid_options",
    ffmpeg_unavailable: "error_ffmpeg_unavailable",
    ffmpeg_start_failed: "error_ffmpeg_start_failed",
    conversion_failed: "error_conversion_failed",
    probe_failed: "error_probe_failed",
    input_file_not_found: "error_input_file_not_found",
    temp_dir_creation_failed: "error_temp_dir_creation_failed",
    timestamp_fetch_failed: "error_timestamp_fetch_failed",
    output_file_not_generated: "error_output_file_not_generated",
  } as const;
  if (typeof code === "string" && code in errorKeys) {
    const message = t(errorKeys[code as keyof typeof errorKeys]);
    if (
      typeof value === "object" &&
      value !== null &&
      "detail" in value &&
      typeof value.detail === "string" &&
      value.detail.trim()
    ) {
      return `${message}: ${value.detail.trim()}`;
    }
    return message;
  }

  const detail = errorDetail(value);
  return detail ? `${t("error_unexpected")}: ${detail}` : t("error_unexpected");
}

function tryParseError(error: string): unknown {
  try {
    return JSON.parse(error);
  } catch {
    return error;
  }
}

function errorDetail(error: unknown): string | null {
  if (typeof error === "string") {
    return error;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "object" && error !== null) {
    if ("message" in error && typeof error.message === "string") {
      return error.message;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return null;
    }
  }

  if (error == null) return null;
  return String(error);
}
