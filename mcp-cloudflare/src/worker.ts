import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const widgetUri = "ui://henkanhakase/convert-image.html";
export default {
  fetch(request: Request): Promise<Response> {
    const origin = new URL(request.url).origin;
    const server = new McpServer(
      { name: "henkanhakase", version: "1.1.0" },
      {
        instructions:
          "Convert images attached to the ChatGPT conversation. The conversion runs in the ChatGPT UI; do not ask for local file paths.",
      },
    );

    server.registerResource(
      "convert-image-widget",
      widgetUri,
      {},
      async () => ({
        contents: [
          {
            uri: widgetUri,
            mimeType: "text/html;profile=mcp-app",
            text: `<!doctype html><html lang="ja"><meta charset="utf-8"><title>画像変換</title><body><main id="app">準備中...</main><script type="module" src="${origin}/widget.js"></script></body></html>`,
            _meta: {
              ui: {
                csp: {
                  connectDomains: [
                    "https://cdn.jsdelivr.net",
                    "https://*.openai.com",
                    "https://*.oaiusercontent.com",
                    "https://*.chatgpt.com",
                  ],
                  resourceDomains: [origin],
                },
              },
            },
          },
        ],
      }),
    );

    server.registerTool(
      "convert_image",
      {
        title: "添付画像を変換",
        description:
          "会話に添付された画像を指定形式に変換します。ChatGPT上の変換UIが処理し、結果をダウンロードできます。ローカルパスは使いません。",
        inputSchema: z
          .object({
            file: z
              .object({
                download_url: z.url(),
                file_id: z.string().min(1),
                mime_type: z.string().optional(),
                file_name: z.string().optional(),
              })
              .strict(),
            outputFormat: z.enum([
              "PNG",
              "JPEG",
              "WebP",
              "GIF",
              "AVIF",
              "BMP",
              "ICO",
            ]),
            width: z.number().int().min(1).max(16384).optional(),
            height: z.number().int().min(1).max(16384).optional(),
          })
          .strict(),
        _meta: {
          ui: { resourceUri: widgetUri },
          "openai/fileParams": ["file"],
        },
      },
      async ({ file, outputFormat, width, height }) => ({
        structuredContent: {
          fileId: file.file_id,
          outputFormat,
          width: width ?? null,
          height: height ?? null,
        },
        content: [
          {
            type: "text",
            text: "ChatGPTの変換UIで処理しています。完了後、変換済み画像をダウンロードできます。",
          },
        ],
      }),
    );

    return createMcpHandler(() => server).fetch(request);
  },
};
