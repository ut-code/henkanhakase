import { App } from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import type { Format } from "../../src/formats.ts";

interface ChatGPTFile {
  file_id: string;
  file_name?: string;
  mime_type?: string;
}

interface ChatGPTBridge {
  getFileDownloadUrl?(input: {
    fileId: string;
  }): Promise<{ downloadUrl: string }>;
  uploadFile?(
    file: File,
    options?: { library?: boolean },
  ): Promise<{ fileId: string }>;
  setWidgetState?(state: {
    modelContent: { fileId: string; outputFormat: Format };
    privateContent: Record<string, never>;
    imageIds: string[];
  }): void;
}

declare global {
  interface Window {
    openai?: ChatGPTBridge;
  }
}

const root = document.querySelector<HTMLElement>("#app");
const bridge = window.openai;

const toolInputSchema = z.object({
  file: z.object({
    file_id: z.string(),
    file_name: z.string().optional(),
    mime_type: z.string().optional(),
  }),
  outputFormat: z.enum(["PNG", "JPEG", "WebP", "GIF", "AVIF", "BMP", "ICO"]),
  width: z.number().optional(),
  height: z.number().optional(),
});

const formats: Record<string, Format> = {
  "image/avif": "AVIF",
  "image/bmp": "BMP",
  "image/gif": "GIF",
  "image/heic": "HEIC",
  "image/heif": "HEIC",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/svg+xml": "SVG",
  "image/webp": "WebP",
  "image/x-icon": "ICO",
  "image/vnd.microsoft.icon": "ICO",
};
const extensions: Record<string, Format> = {
  avif: "AVIF",
  bmp: "BMP",
  gif: "GIF",
  heic: "HEIC",
  ico: "ICO",
  jpg: "JPEG",
  jpeg: "JPEG",
  png: "PNG",
  svg: "SVG",
  webp: "WebP",
};

if (!root) {
  throw new Error("Image conversion UI is unavailable.");
}

let started = false;
root.textContent = "添付画像を待っています...";

const runConversion = async (input: z.infer<typeof toolInputSchema>) => {
  if (started) return;
  started = true;
  root.textContent = "画像を変換しています...";

  try {
    if (
      !bridge?.getFileDownloadUrl ||
      !bridge.uploadFile ||
      !bridge.setWidgetState
    ) {
      throw new Error("ChatGPTのファイルAPIを利用できません。");
    }

    const download = await bridge.getFileDownloadUrl({
      fileId: input.file.file_id,
    });
    const source = await fetch(download.downloadUrl);
    if (!source.ok) {
      throw new Error("添付画像を取得できませんでした。");
    }

    const image = await source.blob();
    const inputFormat =
      formats[
        (
          input.file.mime_type ??
          source.headers.get("content-type") ??
          image.type
        )
          .split(";")[0]
          .toLowerCase()
      ] ??
      extensions[input.file.file_name?.split(".").pop()?.toLowerCase() ?? ""];
    if (!inputFormat) {
      throw new Error("対応していない画像形式です。");
    }

    const { convertBrowserFile } = await import(
      "../../src/utils/browser-ffmpeg-browser.ts"
    );
    const converted = await convertBrowserFile(
      new File(
        [image],
        input.file.file_name ?? `input.${inputFormat.toLowerCase()}`,
        {
          type: input.file.mime_type ?? image.type,
        },
      ),
      inputFormat,
      input.outputFormat,
      { width: input.width, height: input.height },
    );
    const extension =
      input.outputFormat === "JPEG" ? "jpg" : input.outputFormat.toLowerCase();
    const outputFile = new File([converted], `converted.${extension}`, {
      type: converted.type,
    });
    const uploaded = await bridge.uploadFile(outputFile);
    bridge.setWidgetState({
      modelContent: {
        fileId: uploaded.fileId,
        outputFormat: input.outputFormat,
      },
      privateContent: {},
      imageIds: [uploaded.fileId],
    });

    const outputUrl = URL.createObjectURL(converted);
    const link = document.createElement("a");
    link.href = outputUrl;
    link.download = outputFile.name;
    link.textContent = `${outputFile.name} をダウンロード`;
    const preview = document.createElement("img");
    preview.src = outputUrl;
    preview.alt = outputFile.name;
    preview.style.maxWidth = "100%";
    root.replaceChildren(preview, link);
    root.setAttribute("aria-live", "polite");
  } catch (error) {
    root.textContent =
      error instanceof Error ? error.message : "画像の変換に失敗しました。";
  }
};

const app = new App({ name: "henkanhakase", version: "1.1.0" });
app.addEventListener("toolinput", ({ arguments: input }) => {
  const parsedInput = toolInputSchema.safeParse(input);
  if (!parsedInput.success) {
    root.textContent = "変換する画像の情報を読み取れませんでした。";
    return;
  }
  void runConversion(parsedInput.data);
});

void app.connect().catch((error: unknown) => {
  root.textContent =
    error instanceof Error
      ? `アプリを初期化できませんでした: ${error.message}`
      : "アプリを初期化できませんでした。";
});
