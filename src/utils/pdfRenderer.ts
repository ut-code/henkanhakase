import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { MediaDimensions } from "../formats";
import { MAX_DIMENSION } from "./dimension";

export type PdfRenderDpi = 72 | 150 | 300 | 600;

export interface PdfToImageOptions {
  dpi: PdfRenderDpi;
  // 空文字ならすべてのページ。例: "1-3, 5"
  pageRange: string;
}

// PDF の 1pt は 1/72 インチ
const PDF_POINTS_PER_INCH = 72;

// Safari の canvas 面積上限(約16.7Mピクセル)に合わせる
const MAX_CANVAS_AREA = 16_777_216;

// 配布物にコピーする pdf.js の補助ファイル(vite.config.ts の pdfjsAssets を参照)
// 開発時は node_modules から直接配信する。
const pdfjsAssetBase = import.meta.env.DEV
  ? "/node_modules/pdfjs-dist/"
  : `${import.meta.env.BASE_URL}pdfjs/`;

type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<PdfjsModule> | null = null;

// 古い WebView(macOS の WKWebView など)でも動くように legacy ビルドを使い、
// 初回利用時にだけ読み込む。
function loadPdfjs(): Promise<PdfjsModule> {
  pdfjsPromise ??= Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

export interface OpenedPdf {
  doc: PDFDocumentProxy;
  // 使い終わったら必ず呼び、ワーカー側のメモリを解放する
  destroy: () => Promise<void>;
}

export async function openPdfDocument(bytes: Uint8Array): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    // pdf.js は渡したバッファをワーカーへ移すので、呼び出し元の配列を壊さないよう複製する
    data: bytes.slice(),
    cMapUrl: `${pdfjsAssetBase}cmaps/`,
    cMapPacked: true,
    wasmUrl: `${pdfjsAssetBase}wasm/`,
    iccUrl: `${pdfjsAssetBase}iccs/`,
    enableXfa: false,
  });
  try {
    return { doc: await task.promise, destroy: () => task.destroy() };
  } catch (error) {
    void task.destroy();
    throw error;
  }
}

function renderScale(
  pageWidthPt: number,
  pageHeightPt: number,
  dpi: number,
): number {
  let scale = dpi / PDF_POINTS_PER_INCH;
  const longest = Math.max(pageWidthPt, pageHeightPt) * scale;
  if (longest > MAX_DIMENSION) scale *= MAX_DIMENSION / longest;
  const area = pageWidthPt * pageHeightPt * scale * scale;
  if (area > MAX_CANVAS_AREA) scale *= Math.sqrt(MAX_CANVAS_AREA / area);
  return scale;
}

export async function getPdfPageDimensions(
  doc: PDFDocumentProxy,
  pageNumber: number,
  dpi: number,
): Promise<MediaDimensions> {
  const page = await doc.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: renderScale(base.width, base.height, dpi),
    });
    return {
      width: Math.floor(viewport.width),
      height: Math.floor(viewport.height),
    };
  } finally {
    page.cleanup();
  }
}

/**
 * 指定ページを白背景の PNG として描画します。
 */
export async function renderPdfPageToPng(
  doc: PDFDocumentProxy,
  pageNumber: number,
  dpi: number,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  const canvas = document.createElement("canvas");
  try {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: renderScale(base.width, base.height, dpi),
    });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    await page.render({ canvas, viewport, background: "#ffffff" }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("Failed to encode PDF page as PNG"));
      }, "image/png");
    });

    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    page.cleanup();
    // canvas のメモリを早めに解放する
    canvas.width = 0;
    canvas.height = 0;
  }
}

type PageSpan = { start: number | null; end: number | null };

// "1-3, 5, 8-" を範囲の配列に分解する。書式が不正なら null。
function parsePageSpans(input: string): PageSpan[] | null {
  const spans: PageSpan[] = [];
  for (const rawPart of input.split(/[,、，]/)) {
    const part = rawPart.trim();
    if (part === "") continue;

    const range = part.match(/^(\d*)\s*[-~〜]\s*(\d*)$/);
    if (range) {
      if (range[1] === "" && range[2] === "") return null;
      spans.push({
        start: range[1] === "" ? null : Number(range[1]),
        end: range[2] === "" ? null : Number(range[2]),
      });
    } else if (/^\d+$/.test(part)) {
      spans.push({ start: Number(part), end: Number(part) });
    } else {
      return null;
    }
  }
  return spans;
}

/**
 * ページ指定の書式だけを確認します(ページ数がわからない入力欄用)。
 */
export function isValidPageRange(input: string): boolean {
  return parsePageSpans(input) !== null;
}

/**
 * "1-3, 5, 8-" のようなページ指定を、1 始まりのページ番号の配列へ変換します。
 * 空文字ならすべてのページ。範囲外のページは無視し、重複は取り除きます。
 * 書式が不正な場合は null を返します。
 */
export function parsePageRange(
  input: string,
  pageCount: number,
): number[] | null {
  const spans = parsePageSpans(input);
  if (spans === null) return null;
  if (spans.length === 0) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }

  const pages = new Set<number>();
  for (const span of spans) {
    let start = span.start ?? 1;
    let end = span.end ?? pageCount;
    if (start > end) [start, end] = [end, start];
    for (let p = Math.max(1, start); p <= Math.min(pageCount, end); p++) {
      pages.add(p);
    }
  }
  return [...pages].sort((a, b) => a - b);
}
