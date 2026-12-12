import {
  cancelBrowserFfmpeg,
  convertBrowserFile,
  probeDimensions,
} from "@browser-ffmpeg";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  copyFile,
  readFile,
  readTextFile,
  writeFile,
} from "@tauri-apps/plugin-fs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FileIcon from "./assets/file.svg";
import Logo from "./assets/logo.svg";
import UploadIcon from "./assets/upload.svg";
import { AudioOptions } from "./components/AudioOptions";
import { ConversionProgress } from "./components/ConversionProgress";
import Footer from "./components/Footer.tsx";
import { FormatDropdown } from "./components/FormatDropdown";
import { ImageOptions } from "./components/ImageOptions";
import { MediaModal } from "./components/MediaModal";
import { MediaPreview } from "./components/MediaPreview";
import { PdfOptions } from "./components/PdfOptions";
import { PdfToImageOptions } from "./components/PdfToImageOptions";
import { PrivacyPolicy } from "./components/PrivacyPolicy";
import { ResizeOptions } from "./components/ResizeOptions";
import { TermsOfService } from "./components/TermsOfService";
import { VideoOptions } from "./components/VideoOptions";
import {
  DOWNLOAD_PAGE_URL,
  WebDownloadGuide,
} from "./components/WebDownloadGuide";
import {
  AUDIO_FORMATS,
  type AudioCompressionOptions,
  type AudioFormat,
  type Format,
  formatToExtension,
  IMAGE_FORMATS,
  type ImageFormat,
  isAudioFormat,
  type MediaDimensions,
  SUPPORTED_FORMATS,
  VIDEO_FORMATS,
  type VideoFormat,
} from "./formats.ts";
import { useTranslation } from "./i18n";
import {
  clampDimension,
  MAX_DIMENSION,
  normalizeVideoDimension,
} from "./utils/dimension.ts";
import { apiErrorMessage } from "./utils/error.ts";
import { detectFormatFromPath, getExtensionFromPath } from "./utils/path.ts";
import {
  createPdfFromPng,
  type PdfConversionOptions,
} from "./utils/pdfConverter.ts";
import {
  getPdfPageDimensions,
  isValidPageRange,
  openPdfDocument,
  type PdfToImageOptions as PdfToImageOptionsValue,
  parsePageRange,
  renderPdfPageToPng,
} from "./utils/pdfRenderer.ts";
import {
  convertSvgToPngTempFile,
  parseSvgDimensions,
} from "./utils/svgConverter.ts";

interface SourceFileItem {
  id: string;
  name: string;
  path: string;
  format: Format;
  file?: File;
}

interface ConvertedResultItem {
  id: string;
  sourceName: string;
  convertedFilePath: string | null;
  convertedFileName: string | null;
  convertedFileFormat: Format | null;
  error: string | null;
}

async function readSourceBytes(file: SourceFileItem): Promise<Uint8Array> {
  return file.file
    ? new Uint8Array(await file.file.arrayBuffer())
    : await readFile(file.path);
}

// URL のハッシュで利用規約・プライバシーポリシーのページを直接開けるようにする。
function documentPageFromHash(hash: string) {
  if (hash === "#terms") return "terms";
  if (hash === "#privacy") return "privacy";
  return null;
}

function App() {
  const { locale, setLocale, t } = useTranslation();
  const [documentPage, setDocumentPage] = useState(() =>
    documentPageFromHash(window.location.hash),
  );

  useEffect(() => {
    const handleHashChange = () =>
      setDocumentPage(documentPageFromHash(window.location.hash));
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const closeDocumentPage = () => {
    if (documentPageFromHash(window.location.hash)) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
    setDocumentPage(null);
  };

  // 複数ファイルを配列で管理
  const [sourceFiles, setSourceFiles] = useState<SourceFileItem[]>([]);
  const [convertedResults, setConvertedResults] = useState<
    ConvertedResultItem[]
  >([]);
  const [convertedSettingsKey, setConvertedSettingsKey] = useState<
    string | null
  >(null);

  // モーダルプレビュー用のステート
  const [modalItem, setModalItem] = useState<{
    path: string;
    format: Format;
    title: string;
  } | null>(null);

  const [convertedFormat, setConvertedFormat] = useState<Format>("PNG");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [conversionProgress, setConversionProgress] = useState<number | null>(
    null,
  );
  const activeConversionId = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mediaDimensions, setMediaDimensions] =
    useState<MediaDimensions | null>(null);
  const [isProbingDimensions, setIsProbingDimensions] = useState(false);
  const [dimensionProbeError, setDimensionProbeError] = useState<string | null>(
    null,
  );
  const [aspectRatioLocked, setAspectRatioLocked] = useState(true);
  const [resizeMode, setResizeMode] = useState<"individual" | "uniform">(
    "individual",
  );
  const [resizeWidth, setResizeWidth] = useState(1);
  const [resizeHeight, setResizeHeight] = useState(1);
  const [antiAliasing, setAntiAliasing] = useState(true);
  const [lastChangedResizeAxis, setLastChangedResizeAxis] = useState<
    "width" | "height"
  >("width");
  const dimensionProbeId = useRef(0);
  const outputConversionSequences = useRef(new Map<string, number>());

  const [pngCompressionLevel, setPngCompressionLevel] = useState<number>(9);
  const [jpegQV, setJpegQV] = useState<number>(3);
  const [webpQV, setWebpQV] = useState<number>(75);
  const [avifQuality, setAvifQuality] = useState<number>(23);
  const [avifSpeed, setAvifSpeed] = useState<number>(6);
  const [gifFPS, setGifFPS] = useState<number>(15);
  const [gifMaxColors, setGifMaxColors] = useState<number>(256);
  const [videoLoopCount, setVideoLoopCount] = useState<number>(1);
  const [bmpBitDepth, setBmpBitDepth] = useState<number>(24);
  const [bmpCompression, setBmpCompression] = useState<boolean>(false);
  const [pdfOptions, setPdfOptions] = useState<PdfConversionOptions>({
    pageSize: "a4",
    orientation: "auto",
    marginMm: 10,
    fitMode: "contain",
  });
  const [pdfInputOptions, setPdfInputOptions] =
    useState<PdfToImageOptionsValue>({ dpi: 150, pageRange: "" });
  // useCallback の依存を増やさずにサイズ計測で最新の解像度を使うため
  const pdfInputDpiRef = useRef(pdfInputOptions.dpi);
  pdfInputDpiRef.current = pdfInputOptions.dpi;
  const cancelRequestedRef = useRef(false);
  const [icoSizes, setIcoSizes] = useState<number[]>([64, 256]);
  const [icoFitMode, setIcoFitMode] = useState<"pad" | "square">("pad");
  const [videoCrf, setVideoCrf] = useState<number>(23);
  const [webmCrf, setWebmCrf] = useState<number>(31);
  const [aviQV, setAviQV] = useState<number>(3);

  const [audioCompression, setAudioCompression] =
    useState<AudioCompressionOptions>({
      bitrate: "128k",
      flacCompressionLevel: 5,
      vorbisQuality: 4,
      sampleRate: 0, // デフォルトを 「0: 自動(元ファイル維持)」に変更
      channels: 0, // デフォルトを 「0: 自動(元ファイル維持)」に変更
      pcmBitDepth: 16,
    });

  const isVideoOutput = VIDEO_FORMATS.includes(convertedFormat as VideoFormat);
  const hasPdfSource = sourceFiles.some((file) => file.format === "PDF");
  const allSourcesArePdf =
    sourceFiles.length > 0 && sourceFiles.every((f) => f.format === "PDF");
  const pdfPageRangeInvalid =
    hasPdfSource && !isValidPageRange(pdfInputOptions.pageRange);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const appendFileSelectionRef = useRef(false);

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    void listen<{ conversionId: string; progress: number | null }>(
      "conversion-progress",
      (event) => {
        if (event.payload.conversionId === activeConversionId.current)
          setConversionProgress(event.payload.progress);
      },
    ).then((dispose) => {
      unlisten = dispose;
    });
    return () => unlisten?.();
  }, []);

  // 詳細パネルの開閉ではなく、実際に変換結果へ影響する設定だけを比較する。
  const conversionSettingsKey = JSON.stringify({
    convertedFormat,
    resize:
      !isAudioFormat(convertedFormat) && mediaDimensions
        ? {
            width: resizeWidth,
            height: resizeHeight,
            aspectRatioLocked,
            antiAliasing,
            resizeMode,
          }
        : null,
    pngCompressionLevel,
    jpegQV,
    webpQV,
    avifQuality,
    avifSpeed,
    gifFPS,
    gifMaxColors,
    bmpBitDepth,
    bmpCompression,
    pdfOptions,
    pdfInput: hasPdfSource ? pdfInputOptions : null,
    icoSizes,
    icoFitMode,
    videoCrf,
    webmCrf,
    aviQV,
    videoLoopCount,
    audioCompression,
  });
  const conversionSettingsChanged =
    convertedResults.length > 0 &&
    convertedSettingsKey !== conversionSettingsKey;

  // 選択されているすべてのファイルに対応する出力フォーマット候補を出す
  const availableOutputFormats = useMemo<Format[]>(() => {
    if (sourceFiles.length === 0) return [];

    const getAvailableFormats = (file: SourceFileItem): Format[] => {
      if (file.format === "HEIC") {
        return [...IMAGE_FORMATS.filter((f) => !["HEIC", "SVG"].includes(f))];
      } else if (file.format === "PDF") {
        // PDF はページごとに画像へ書き出す
        return [
          ...IMAGE_FORMATS.filter((f) => !["HEIC", "SVG", "PDF"].includes(f)),
        ];
      } else if (file.format === "GIF") {
        return [
          ...IMAGE_FORMATS.filter((f) => !["HEIC", "ICO", "SVG"].includes(f)),
          ...VIDEO_FORMATS,
        ];
      } else if (VIDEO_FORMATS.includes(file.format as VideoFormat)) {
        return [...VIDEO_FORMATS, "GIF", ...AUDIO_FORMATS];
      } else if (AUDIO_FORMATS.includes(file.format as AudioFormat)) {
        return [...AUDIO_FORMATS];
      } else {
        return IMAGE_FORMATS.filter(
          (format) => !["HEIC", "SVG"].includes(format),
        );
      }
    };
    // 全てのファイルのavailableFormatsの共通部分を返す
    return sourceFiles.reduce((acc, file) => {
      const fileFormats = getAvailableFormats(file);
      return acc.filter((format) => fileFormats.includes(format));
    }, getAvailableFormats(sourceFiles[0]));
  }, [sourceFiles]);

  // 全てのファイルに対応する出力フォーマットがない場合
  const isMixedMediaType = useMemo(() => {
    if (sourceFiles.length === 0) return false;
    return availableOutputFormats.length === 0;
  }, [availableOutputFormats, sourceFiles.length]);

  // 古い一時ファイルを破棄するヘルパー
  const cleanupOldTempFiles = useCallback((results: ConvertedResultItem[]) => {
    for (const res of results) {
      if (res.convertedFilePath) {
        if (isTauri()) {
          invoke("cleanup_temp_file", { path: res.convertedFilePath }).catch(
            console.error,
          );
        } else if (res.convertedFilePath.startsWith("blob:")) {
          URL.revokeObjectURL(res.convertedFilePath);
        }
      }
    }
  }, []);

  // メディアサイズなどの初期計測を行う関数
  const probeFileDimensions = useCallback(async (file: SourceFileItem) => {
    if (AUDIO_FORMATS.includes(file.format as AudioFormat)) {
      setIsProbingDimensions(false);
      setMediaDimensions(null);
      return;
    }

    setIsProbingDimensions(true);
    const probeId = ++dimensionProbeId.current;

    try {
      let dimensions: MediaDimensions;

      if (file.format === "SVG") {
        const svgText = file.file
          ? await file.file.text()
          : await readTextFile(file.path);
        dimensions = parseSvgDimensions(svgText);
      } else if (file.format === "PDF") {
        // 1ページ目を現在の解像度で描画したときのサイズ
        const pdf = await openPdfDocument(await readSourceBytes(file));
        try {
          dimensions = await getPdfPageDimensions(
            pdf.doc,
            1,
            pdfInputDpiRef.current,
          );
        } finally {
          void pdf.destroy();
        }
      } else if (file.file) {
        dimensions = await probeDimensions(file.file, file.format);
      } else {
        dimensions = await invoke<MediaDimensions>("probe_media_dimensions", {
          request: {
            inputPath: file.path,
            inputFormat: formatToExtension(file.format),
          },
        });
      }

      if (probeId !== dimensionProbeId.current) return;

      setMediaDimensions(dimensions);
      setResizeWidth(clampDimension(dimensions.width));
      setResizeHeight(clampDimension(dimensions.height));
    } catch (probeError) {
      if (probeId !== dimensionProbeId.current) return;
      setDimensionProbeError(
        `サイズの取得に失敗しました: ${String(probeError)}`,
      );
    } finally {
      if (probeId === dimensionProbeId.current) {
        setIsProbingDimensions(false);
      }
    }
  }, []);

  // 選択された複数ファイルパスを一度に受け取り処理する関数
  const processSelectedFiles = useCallback(
    async (inputs: Array<string | File>, append = false) => {
      if (!inputs || inputs.length === 0) return;

      const validFiles: SourceFileItem[] = [];
      const errors: string[] = [];

      for (const input of inputs) {
        if (!input) continue;

        const isFile = input instanceof File;
        const fileName = isFile
          ? input.name
          : (input.split(/[/\\]/).pop() ?? input);
        const detectedFormat = detectFormatFromPath(fileName);

        if (!detectedFormat) {
          errors.push(
            t("unsupportedFormat", {
              type: getExtensionFromPath(fileName) || "unknown",
              formats: SUPPORTED_FORMATS.join(", "),
            }),
          );
          continue;
        }

        // ブラウザ版の FFmpeg(WASM)では PDF から描画したページの変換が
        // メモリエラーで失敗するため、PDF 入力はデスクトップ版のみ対応する。
        if (detectedFormat === "PDF" && !isTauri()) {
          errors.push(t("pdfInputDesktopOnly", { name: fileName }));
          continue;
        }

        const path = isFile ? URL.createObjectURL(input) : input;
        validFiles.push({
          id: `${path}-${Date.now()}-${Math.random()}`,
          name: fileName,
          path,
          format: detectedFormat,
          ...(isFile ? { file: input } : {}),
        });
      }

      if (errors.length > 0) {
        setError(errors.join("\n"));
      } else {
        setError(null);
      }

      // 有効なファイルが1つもない場合はここで終了（クラッシュ防止）
      if (validFiles.length === 0) return;

      // 古い変換結果のクリア
      setConvertedResults((prev) => {
        cleanupOldTempFiles(prev);
        return [];
      });

      setConvertedSettingsKey(null);
      setDimensionProbeError(null);
      setAspectRatioLocked(true);
      setAntiAliasing(true);
      setLastChangedResizeAxis("width");

      // sourceFiles を更新し、その時点の最新配列を使って処理を行う
      setSourceFiles((prevFiles) => {
        const nextFiles = append ? [...prevFiles, ...validFiles] : validFiles;

        // 最初のファイルが存在する場合のみフォーマット切り替え & probe 実行
        const firstFile = nextFiles[0];
        if (firstFile?.format) {
          if (!append || prevFiles.length === 0) {
            if (firstFile.format === "HEIC" || firstFile.format === "SVG") {
              setConvertedFormat("PNG");
            } else if (firstFile.format === "GIF") {
              setConvertedFormat("MP4");
            } else if (
              VIDEO_FORMATS.includes(firstFile.format as VideoFormat)
            ) {
              setConvertedFormat("GIF");
            } else if (
              AUDIO_FORMATS.includes(firstFile.format as AudioFormat)
            ) {
              setConvertedFormat("MP3");
            } else {
              setConvertedFormat("PNG");
            }
            probeFileDimensions(firstFile);
          }
        }

        return nextFiles;
      });
    },
    [cleanupOldTempFiles, probeFileDimensions, t],
  );

  // ファイル削除処理
  const removeSourceFile = (id: string) => {
    setSourceFiles((prev) => {
      const filtered = prev.filter((f) => f.id !== id);
      if (filtered.length > 0 && prev[0].id === id) {
        // 先頭ファイルが削除された場合、次の先頭ファイルで probe を再実行
        probeFileDimensions(filtered[0]);
      } else if (filtered.length === 0) {
        setMediaDimensions(null);
      }
      return filtered;
    });
  };

  // 一括クリア処理
  const clearAllSourceFiles = () => {
    setSourceFiles([]);
    setMediaDimensions(null);
    setConvertedResults((prev) => {
      cleanupOldTempFiles(prev);
      return [];
    });
  };

  const selectFileWithDialog = async (append = false) => {
    if (!isTauri()) {
      appendFileSelectionRef.current = append;
      fileInputRef.current?.click();
      return;
    }
    try {
      const selected = await open({
        multiple: true,
        directory: false,
      });

      if (Array.isArray(selected)) {
        await processSelectedFiles(selected, append);
      } else if (selected && typeof selected === "string") {
        await processSelectedFiles([selected], append);
      }
    } catch (err) {
      console.log(err);
      setError(t("fileSelectError", { error: String(err) }));
    }
  };

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;

    const setupDragDrop = async () => {
      unlisten = await getCurrentWebview().onDragDropEvent((event) => {
        if (event.payload.type === "drop") {
          const paths = event.payload.paths;
          if (paths && paths.length > 0) {
            processSelectedFiles(paths, true);
          }
        }
      });
    };

    setupDragDrop();

    return () => {
      if (unlisten) unlisten();
    };
  }, [processSelectedFiles]);

  const buildConversionOptions = (
    targetFileDimensions?: MediaDimensions | null,
    skipResize = false,
  ) => {
    let resizeOptions = {};

    if (
      !skipResize &&
      !isAudioFormat(convertedFormat) &&
      convertedFormat !== "ICO"
    ) {
      if (resizeMode === "uniform" && mediaDimensions) {
        resizeOptions = {
          width: resizeWidth,
          height: resizeHeight,
          antiAliasing,
        };
      } else if (resizeMode === "individual" && targetFileDimensions) {
        if (aspectRatioLocked && mediaDimensions) {
          const scale = resizeWidth / mediaDimensions.width;
          let calculatedWidth = Math.round(targetFileDimensions.width * scale);
          let calculatedHeight = Math.round(
            targetFileDimensions.height * scale,
          );

          if (isVideoOutput) {
            calculatedWidth = normalizeVideoDimension(calculatedWidth);
            calculatedHeight = normalizeVideoDimension(calculatedHeight);
          } else {
            calculatedWidth = clampDimension(calculatedWidth);
            calculatedHeight = clampDimension(calculatedHeight);
          }

          resizeOptions = {
            width: calculatedWidth,
            height: calculatedHeight,
            antiAliasing,
          };
        } else {
          resizeOptions = {
            width: resizeWidth,
            height: resizeHeight,
            antiAliasing,
          };
        }
      } else if (mediaDimensions) {
        resizeOptions = {
          width: resizeWidth,
          height: resizeHeight,
          antiAliasing,
        };
      }
    }

    switch (convertedFormat) {
      case "PNG":
        return {
          ...resizeOptions,
          compressionLevel: pngCompressionLevel,
        };
      case "JPEG":
        return {
          ...resizeOptions,
          qVJpeg: jpegQV,
        };
      case "WebP":
        return {
          ...resizeOptions,
          qVWebp: webpQV,
        };
      case "AVIF":
        return {
          ...resizeOptions,
          avifQuality,
          avifSpeed,
        };
      case "BMP":
        return {
          ...resizeOptions,
          bmpBitDepth,
          bmpCompression,
        };
      case "ICO":
        return {
          icoSizes,
          icoFitMode,
          antiAliasing,
        };
      case "GIF":
        return {
          ...resizeOptions,
          fps: gifFPS,
          maxColors: gifMaxColors,
        };
      case "MP4":
      case "MOV":
        return {
          ...resizeOptions,
          crf: videoCrf,
          loopCount: videoLoopCount,
        };
      case "WebM":
        return {
          ...resizeOptions,
          crfVp9: webmCrf,
          loopCount: videoLoopCount,
        };
      case "AVI":
        return {
          ...resizeOptions,
          qVAvi: aviQV,
          loopCount: videoLoopCount,
        };
      default:
        if (isAudioFormat(convertedFormat)) {
          const commonAudio = {
            sampleRate:
              audioCompression.sampleRate > 0
                ? audioCompression.sampleRate
                : undefined,
            channels:
              audioCompression.channels > 0
                ? audioCompression.channels
                : undefined,
          };

          switch (convertedFormat) {
            case "MP3":
            case "M4A":
            case "AAC":
            case "WMA":
            case "OPUS":
              return {
                audio: {
                  ...commonAudio,
                  bitrate: audioCompression.bitrate,
                },
              };

            case "FLAC":
              return {
                audio: {
                  ...commonAudio,
                  flacCompressionLevel: audioCompression.flacCompressionLevel,
                },
              };

            case "OGG":
              return {
                audio: {
                  ...commonAudio,
                  vorbisQuality: audioCompression.vorbisQuality,
                },
              };

            case "WAV":
            case "AIFF":
              return {
                audio: {
                  ...commonAudio,
                  pcmBitDepth: audioCompression.pcmBitDepth,
                },
              };
          }
        }
    }

    return undefined;
  };

  const cancelConversion = async () => {
    // 残りのファイル・ページも処理しない
    cancelRequestedRef.current = true;
    try {
      if (isTauri()) {
        await invoke("cancel_conversion");
      } else {
        cancelBrowserFfmpeg();
        setIsConverting(false);
      }
    } catch (cancelError) {
      console.error(t("cancelFailed"), cancelError);
    }
  };

  // 同じ名前の出力が重ならないよう、元ファイル名ごとに連番を振る
  const nextOutputSequence = (stem: string) => {
    const sequence = (outputConversionSequences.current.get(stem) ?? 0) + 1;
    outputConversionSequences.current.set(stem, sequence);
    return sequence;
  };

  // PDF から描画した PNG を、SVG と同じく一時ファイル経由で出力形式へ変換する。
  // PDF 入力はデスクトップ版のみ対応(processSelectedFiles を参照)。
  const convertRenderedPng = async (
    rendered: { bytes: Uint8Array; width: number; height: number },
    stem: string,
  ): Promise<string> => {
    // PDF のページサイズは解像度設定で決めるので、ユーザーのリサイズ設定は使わず、
    // 通常の画像変換と同じく描画したサイズをそのまま指定する。
    const options =
      convertedFormat === "ICO"
        ? buildConversionOptions(null, true)
        : {
            ...buildConversionOptions(null, true),
            width: rendered.width,
            height: rendered.height,
            antiAliasing: true,
          };

    const tempPngPath = await invoke<string>("create_temp_file_path", {
      extension: "png",
    });
    try {
      await writeFile(tempPngPath, rendered.bytes);
      return await invoke<string>("convert_file", {
        request: {
          inputPath: tempPngPath,
          stem,
          conversionId: crypto.randomUUID(),
          inputFormat: "png",
          outputFormat: formatToExtension(convertedFormat),
          options,
        },
      });
    } finally {
      invoke("cleanup_temp_file", { path: tempPngPath }).catch(console.error);
    }
  };

  // PDF の各ページを1枚ずつ画像にして結果へ追加する
  const convertPdfSource = async (
    file: SourceFileItem,
    results: ConvertedResultItem[],
  ) => {
    const stem = file.name.replace(/\.[^.]+$/, "");
    const extension = formatToExtension(convertedFormat);
    const pdf = await openPdfDocument(await readSourceBytes(file));
    const { doc } = pdf;

    try {
      const pages = parsePageRange(pdfInputOptions.pageRange, doc.numPages);
      if (!pages || pages.length === 0) {
        throw new Error(t("pdfNoPagesSelected", { count: doc.numPages }));
      }

      const sequence = nextOutputSequence(stem);
      // ファイル名順に並ぶよう、ページ番号の桁をそろえる
      const digits = String(doc.numPages).length;

      for (const [index, pageNumber] of pages.entries()) {
        if (cancelRequestedRef.current) break;
        setConversionProgress(Math.round((index / pages.length) * 100));

        const pageLabel = String(pageNumber).padStart(digits, "0");
        const pageStem = `${stem}_${sequence}_p${pageLabel}`;
        const id = `${file.id}-p${pageNumber}`;
        const sourceName = `${file.name} (p.${pageNumber})`;

        try {
          const rendered = await renderPdfPageToPng(
            doc,
            pageNumber,
            pdfInputOptions.dpi,
          );
          const outputPath = await convertRenderedPng(rendered, pageStem);
          results.push({
            id,
            sourceName,
            convertedFilePath: outputPath,
            convertedFileName: `${pageStem}.${extension}`,
            convertedFileFormat: convertedFormat,
            error: null,
          });
        } catch (err) {
          // 1ページの失敗で残りのページを止めない
          results.push({
            id,
            sourceName,
            convertedFilePath: null,
            convertedFileName: null,
            convertedFileFormat: null,
            error: apiErrorMessage(err, t),
          });
        }
      }
    } finally {
      void pdf.destroy();
    }
  };

  // 複数ファイルを一括で順次変換する処理
  const convertFiles = async () => {
    if (sourceFiles.length === 0 || isMixedMediaType || pdfPageRangeInvalid)
      return;

    cancelRequestedRef.current = false;

    const settingsKeyAtConversion = conversionSettingsKey;
    setIsConverting(true);
    setConversionProgress(null);
    setError(null);

    // 一時ファイルのクリーンアップ
    cleanupOldTempFiles(convertedResults);
    setConvertedResults([]);

    const newResults: ConvertedResultItem[] = [];

    for (const file of sourceFiles) {
      if (cancelRequestedRef.current) break;
      let tempPngPathToCleanup: string | null = null;
      let tempPdfPathToCleanup: string | null = null;
      try {
        if (file.format === "PDF") {
          activeConversionId.current = null;
          await convertPdfSource(file, newResults);
          continue;
        }

        const conversionId = crypto.randomUUID();
        activeConversionId.current = conversionId;
        setConversionProgress(null);
        const extension = formatToExtension(convertedFormat);
        const inputExtension = formatToExtension(file.format);
        const stem = file.name.replace(/\.[^.]+$/, "");

        let fileDimensions: MediaDimensions | null = null;
        if (!isAudioFormat(convertedFormat) && resizeMode === "individual") {
          try {
            if (file.format === "SVG") {
              const svgText = await readTextFile(file.path);
              fileDimensions = parseSvgDimensions(svgText);
            } else if (file.file) {
              fileDimensions = await probeDimensions(file.file, file.format);
            } else {
              fileDimensions = await invoke<MediaDimensions>(
                "probe_media_dimensions",
                {
                  request: {
                    inputPath: file.path,
                    inputFormat: inputExtension,
                  },
                },
              );
            }
          } catch (probeErr) {
            console.warn("Probe error for file:", file.name, probeErr);
          }
        }

        let outputTempPath: string;

        if (convertedFormat === "PDF") {
          let pngBytes: Uint8Array;

          if (isTauri()) {
            // Tauri版：SVGは専用処理、それ以外は既存の変換処理でPNG化
            if (file.format === "SVG") {
              tempPngPathToCleanup = await convertSvgToPngTempFile(file.path);
            } else {
              tempPngPathToCleanup = await invoke<string>("convert_file", {
                request: {
                  inputPath: file.path,
                  stem: `${stem}_pdf_intermediate`,
                  conversionId,
                  inputFormat: inputExtension,
                  outputFormat: "png",
                  options: {},
                },
              });
            }

            pngBytes = await readFile(tempPngPathToCleanup);
          } else {
            const sourceFile = file.file;
            if (!sourceFile) {
              throw new Error("Browser source file is unavailable");
            }

            // ブラウザ版：SVGはCanvasでPNG化し、それ以外は既存処理を使う
            if (file.format === "SVG") {
              const sourceUrl = URL.createObjectURL(sourceFile);

              try {
                const image = new Image();
                image.src = sourceUrl;
                await image.decode();

                const canvas = document.createElement("canvas");
                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;

                const context = canvas.getContext("2d");
                if (!context) {
                  throw new Error("Canvas context is unavailable");
                }

                context.drawImage(image, 0, 0);

                const pngBlob = await new Promise<Blob>((resolve, reject) => {
                  canvas.toBlob((blob) => {
                    if (blob) resolve(blob);
                    else reject(new Error("Failed to create PNG"));
                  }, "image/png");
                });

                pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
              } finally {
                URL.revokeObjectURL(sourceUrl);
              }
            } else {
              const pngBlob = await convertBrowserFile(
                sourceFile,
                file.format,
                "PNG",
                {},
              );
              pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
            }
          }

          const pdfBytes = createPdfFromPng(pngBytes, pdfOptions);

          if (isTauri()) {
            tempPdfPathToCleanup = await invoke<string>(
              "create_temp_file_path",
              { extension: "pdf" },
            );
            await writeFile(tempPdfPathToCleanup, pdfBytes);
            outputTempPath = tempPdfPathToCleanup;

            if (tempPngPathToCleanup) {
              await invoke("cleanup_temp_file", {
                path: tempPngPathToCleanup,
              });
              tempPngPathToCleanup = null;
            }

            // 正常に生成したPDFは共通のエラー処理で削除しない
            tempPdfPathToCleanup = null;
          } else {
            const pdfBuffer = new ArrayBuffer(pdfBytes.byteLength);
            new Uint8Array(pdfBuffer).set(pdfBytes);

            outputTempPath = URL.createObjectURL(
              new Blob([pdfBuffer], { type: "application/pdf" }),
            );
          }

          const sequence = nextOutputSequence(stem);

          newResults.push({
            id: file.id,
            sourceName: file.name,
            convertedFilePath: outputTempPath,
            convertedFileName: `${stem}_${sequence}.pdf`,
            convertedFileFormat: "PDF",
            error: null,
          });

          continue;
        }

        let inputPathForConversion = file.path;
        let inputFormatForConversion = inputExtension;

        // Tauri版ではSVGを中間PNGに変換してから後続処理へ渡す
        if (isTauri() && file.format === "SVG") {
          tempPngPathToCleanup = await convertSvgToPngTempFile(file.path);
          inputPathForConversion = tempPngPathToCleanup;
          inputFormatForConversion = "png";
        }

        outputTempPath = isTauri()
          ? await invoke<string>("convert_file", {
              request: {
                inputPath: inputPathForConversion,
                stem,
                conversionId,
                inputFormat: inputFormatForConversion,
                outputFormat: extension,
                options: buildConversionOptions(fileDimensions),
              },
            })
          : URL.createObjectURL(
              await convertBrowserFile(
                file.file ??
                  (() => {
                    throw new Error("Browser source file is unavailable");
                  })(),
                file.format,
                convertedFormat,
                buildConversionOptions(fileDimensions),
              ),
            );

        // SVGから他形式への変換で使用した一時PNGの削除処理
        if (tempPngPathToCleanup) {
          invoke("cleanup_temp_file", { path: tempPngPathToCleanup }).catch(
            console.error,
          );
        }

        const sequence = nextOutputSequence(stem);
        const outputName = `${stem}_${sequence}.${extension}`;

        newResults.push({
          id: file.id,
          sourceName: file.name,
          convertedFilePath: outputTempPath,
          convertedFileName: outputName,
          convertedFileFormat: convertedFormat,
          error: null,
        });
      } catch (err) {
        if (tempPngPathToCleanup) {
          invoke("cleanup_temp_file", { path: tempPngPathToCleanup }).catch(
            console.error,
          );
        }
        if (tempPdfPathToCleanup) {
          invoke("cleanup_temp_file", { path: tempPdfPathToCleanup }).catch(
            console.error,
          );
        }
        // 個別のエラーハンドリング：失敗してもループを中断しない
        newResults.push({
          id: file.id,
          sourceName: file.name,
          convertedFilePath: null,
          convertedFileName: null,
          convertedFileFormat: null,
          error: apiErrorMessage(err, t),
        });
      }
    }

    setConvertedResults(newResults);
    setConvertedSettingsKey(settingsKeyAtConversion);
    setIsConverting(false);
    activeConversionId.current = null;
  };

  // 個別保存機能
  const saveSingleFile = async (res: ConvertedResultItem) => {
    if (!res.convertedFilePath || !res.convertedFileName) return;

    try {
      if (!isTauri()) {
        const link = document.createElement("a");
        link.href = res.convertedFilePath;
        link.download = res.convertedFileName;
        link.click();
        return;
      }

      const savePath = await save({ defaultPath: res.convertedFileName });
      if (savePath && typeof savePath === "string") {
        await copyFile(res.convertedFilePath, savePath);
      }
    } catch (saveErr) {
      console.error(t("saveFailed"), saveErr);
    }
  };

  // 一括保存機能（フォルダ選択）
  const saveAllFiles = async () => {
    const validResults = convertedResults.filter(
      (r) => r.convertedFilePath && r.convertedFileName,
    );
    if (validResults.length === 0) return;

    if (!isTauri()) {
      for (const res of validResults) {
        if (res.convertedFilePath && res.convertedFileName) {
          const link = document.createElement("a");
          link.href = res.convertedFilePath;
          link.download = res.convertedFileName;
          link.click();
        }
      }
      return;
    }

    try {
      const selectedDir = await open({
        directory: true,
        multiple: false,
      });

      if (!selectedDir || typeof selectedDir !== "string") return;

      for (const res of validResults) {
        if (res.convertedFilePath && res.convertedFileName) {
          const destinationPath = `${selectedDir}/${res.convertedFileName}`;
          await copyFile(res.convertedFilePath, destinationPath);
        }
      }
    } catch (saveErr) {
      console.error(t("saveFailed"), saveErr);
    }
  };

  const handleFormatChange = (newFormat: Format) => {
    setConvertedFormat(newFormat);

    if (mediaDimensions) {
      if (VIDEO_FORMATS.includes(newFormat as VideoFormat)) {
        setResizeWidth(normalizeVideoDimension(resizeWidth));
        setResizeHeight(normalizeVideoDimension(resizeHeight));
      } else if (newFormat === "ICO") {
        // ICO形式選択時、256x256以内にアスペクト比を維持してクランプ
        const ratio = mediaDimensions.width / mediaDimensions.height;
        let w = resizeWidth;
        let h = resizeHeight;

        if (w > 256 || h > 256) {
          if (ratio >= 1) {
            w = 256;
            h = Math.max(1, Math.round(256 / ratio));
          } else {
            h = 256;
            w = Math.max(1, Math.round(256 * ratio));
          }
        }
        setResizeWidth(w);
        setResizeHeight(h);
      }
    }
  };

  const normalizeOutputDimensions = (width: number, height: number) => {
    if (isVideoOutput) {
      return {
        width: normalizeVideoDimension(width),
        height: normalizeVideoDimension(height),
      };
    }

    return {
      width: clampDimension(width),
      height: clampDimension(height),
    };
  };

  const updateLockedDimensions = (value: number, axis: "width" | "height") => {
    if (!mediaDimensions) return;

    const ratio = mediaDimensions.width / mediaDimensions.height;
    const maxAllowed = convertedFormat === "ICO" ? 256 : MAX_DIMENSION;

    let width = axis === "width" ? clampDimension(value) : resizeWidth;
    let height = axis === "height" ? clampDimension(value) : resizeHeight;

    if (axis === "width") {
      width = Math.min(width, maxAllowed);
      height = Math.round(width / ratio);
      if (height > maxAllowed) {
        height = maxAllowed;
        width = Math.round(height * ratio);
      }
    } else {
      height = Math.min(height, maxAllowed);
      width = Math.round(height * ratio);
      if (width > maxAllowed) {
        width = maxAllowed;
        height = Math.round(width / ratio);
      }
    }

    const normalized = normalizeOutputDimensions(width, height);
    setResizeWidth(normalized.width);
    setResizeHeight(normalized.height);
  };

  const handleResizeWidthChange = (value: number) => {
    setLastChangedResizeAxis("width");
    if (aspectRatioLocked) {
      updateLockedDimensions(value, "width");
      return;
    }
    setResizeWidth(
      isVideoOutput ? normalizeVideoDimension(value) : clampDimension(value),
    );
  };

  const handleResizeHeightChange = (value: number) => {
    setLastChangedResizeAxis("height");
    if (aspectRatioLocked) {
      updateLockedDimensions(value, "height");
      return;
    }
    setResizeHeight(
      isVideoOutput ? normalizeVideoDimension(value) : clampDimension(value),
    );
  };

  const handleAspectRatioLockedChange = (locked: boolean) => {
    setAspectRatioLocked(locked);
    if (locked) {
      updateLockedDimensions(
        lastChangedResizeAxis === "width" ? resizeWidth : resizeHeight,
        lastChangedResizeAxis,
      );
    }
  };

  const successfulConversionsCount = convertedResults.filter(
    (r) => r.convertedFilePath,
  ).length;

  if (documentPage === "terms") {
    return <TermsOfService onBack={closeDocumentPage} />;
  }
  if (documentPage === "privacy") {
    return <PrivacyPolicy onBack={closeDocumentPage} />;
  }

  return (
    <main
      className="
        flex min-h-screen flex-col
        bg-white
        font-['Noto_Sans_JP',sans-serif]
        text-[var(--color-ink)]
        antialiased
      "
    >
      {/* Header */}
      <header
        className="
          grid h-24 shrink-0 grid-cols-[1fr_auto_1fr] items-center
          bg-[var(--color-secondary)]
          px-10
          max-[980px]:h-auto
          max-[980px]:grid-cols-[1fr_auto]
          max-[980px]:gap-3
          max-[980px]:px-5
          max-[980px]:py-4
        "
      >
        <div
          className="
            flex items-center gap-3
            font-['Plus_Jakarta_Sans','Noto_Sans_JP',sans-serif]
            text-xl font-bold
            tracking-[-0.3px]
            text-[var(--color-ink)]
          "
        >
          <img src={Logo} alt="" className="h-10 w-auto shrink-0" />
          <span className="text-[var(--color-primary)]">{t("appName")}</span>
        </div>

        {/* Web 版のみヘッダー中央にダウンロードページへのリンクを表示 */}
        <div
          className={
            isTauri()
              ? "max-[980px]:hidden"
              : "flex justify-center max-[980px]:order-3 max-[980px]:col-span-2"
          }
        >
          {!isTauri() && (
            <a
              href={DOWNLOAD_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="
                inline-flex items-center justify-center
                rounded-xl bg-[var(--color-primary)] px-6 py-2.5
                text-sm font-bold text-white shadow-xs
                transition hover:bg-[var(--color-primary-hover)]
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]
              "
            >
              {t("headerDownloadGuide")}
              <span aria-hidden="true" className="ml-1.5">
                ↗
              </span>
            </a>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 text-xs text-[var(--color-muted)]">
          <label className="flex items-center gap-1">
            <span className="sr-only">{t("language")}</span>
            <select
              value={locale}
              onChange={(event) =>
                setLocale(event.target.value as typeof locale)
              }
              className="cursor-pointer rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] outline-none transition hover:border-[var(--color-primary)] focus:border-[var(--color-primary)]"
            >
              <option value="ja">日本語</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>
      </header>

      {/* Workspace */}
      <section
        className="
          mx-auto grid flex-1 items-stretch gap-8
          w-[min(1190px,calc(100%-80px))]
          grid-cols-[minmax(280px,1fr)_220px_minmax(280px,1fr)]
          py-10

          max-[980px]:w-[min(680px,calc(100%-40px))]
          max-[980px]:grid-cols-1
          max-[980px]:gap-6
          max-[980px]:py-7
        "
        aria-label={t("conversionWorkspace")}
      >
        {/* Input Panel */}
        <div
          className={`
            flex min-h-90 flex-col
            rounded-2xl
            bg-[var(--color-secondary)]
            ${sourceFiles.length > 0 ? "p-5" : ""}

            max-[980px]:order-0
            max-[980px]:min-h-0
          `}
        >
          {sourceFiles.length > 0 && (
            <div className="flex items-center justify-end p-5 pb-0"></div>
          )}

          {sourceFiles.length === 0 ? (
            <button
              type="button"
              className="
                flex flex-1 min-h-60 w-full cursor-pointer
                flex-col items-center justify-center
                rounded-2xl
                border-[1.5px] border-dashed
                border-[var(--color-drop-border)]
                bg-white/75
                p-6
                text-[var(--color-muted)]
                transition duration-200
                hover:border-[var(--color-primary)]
                hover:bg-[var(--color-accent-soft)]

                max-[980px]:min-h-50
              "
              onClick={() => selectFileWithDialog(false)}
              onDragOver={(event) => {
                if (!isTauri()) event.preventDefault();
              }}
              onDrop={(event) => {
                if (isTauri()) return;
                event.preventDefault();
                const files = Array.from(event.dataTransfer.files);
                void processSelectedFiles(files);
              }}
            >
              <span
                className="
                  grid size-12 place-items-center
                  rounded-xl
                  text-[var(--color-primary)]
                "
              >
                <img src={UploadIcon} className="size-10" alt="" />
              </span>

              <strong
                className="
                  mt-3.5 mb-1
                  max-w-full
                  overflow-hidden
                  text-ellipsis
                  whitespace-nowrap
                  text-sm
                  text-[var(--color-ink)]
                "
              >
                {t("dropFile")}
              </strong>
            </button>
          ) : (
            <div className="flex flex-1 flex-col justify-between min-h-0">
              <div className="-m-1 max-h-64 overflow-y-auto p-1 pr-1.5">
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {sourceFiles.map((f) => (
                    <li
                      key={f.id}
                      className="flex flex-col rounded-xl bg-white/90 p-2 text-xs shadow-[0_2px_8px_rgb(var(--color-ink-rgb)/0.12)] transition-shadow hover:shadow-[0_4px_12px_rgb(var(--color-ink-rgb)/0.16)]"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[var(--color-secondary)]">
                        <button
                          type="button"
                          onClick={() =>
                            setModalItem({
                              path: f.path,
                              format: f.format,
                              title: f.name,
                            })
                          }
                          className="group relative size-full cursor-pointer [&_img]:size-full [&_img]:object-cover [&_video]:size-full [&_video]:object-cover"
                          title={t("clickToEnlarge")}
                        >
                          <MediaPreview path={f.path} format={f.format} />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30 text-xs text-white opacity-0 transition group-hover:opacity-100">
                            🔍
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSourceFile(f.id)}
                          className="absolute top-1.5 right-1.5 grid size-5 cursor-pointer place-items-center rounded-full bg-black/55 text-[10px] text-white transition hover:bg-[var(--color-danger)]"
                          title={t("delete")}
                        >
                          ✕
                        </button>
                      </div>
                      <div className="mt-1.5 min-w-0 text-left">
                        <div className="truncate font-medium text-[var(--color-ink)]">
                          {f.name}
                        </div>
                        <div className="text-[10px] font-medium text-[var(--color-muted)]">
                          {f.format}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex shrink-0 items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={clearAllSourceFiles}
                  className="
                    shrink-0 cursor-pointer
                    rounded-lg border-0 bg-transparent
                    px-3 py-2
                    text-xs font-bold text-[var(--color-danger)]
                    transition duration-200
                    hover:bg-[var(--color-danger)]/10
                  "
                >
                  {t("clearAll")}
                </button>
                <button
                  type="button"
                  onClick={() => selectFileWithDialog(true)}
                  className="
                    cursor-pointer
                    rounded-lg
                    bg-[var(--color-primary)]
                    px-4 py-2
                    text-xs font-bold text-white
                    transition duration-200
                    hover:bg-[var(--color-primary-hover)]
                  "
                >
                  {t("addFile")}
                </button>
              </div>
            </div>
          )}

          {!isTauri() && (
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                void processSelectedFiles(
                  files,
                  appendFileSelectionRef.current,
                );
              }}
            />
          )}

          {isMixedMediaType && (
            <p className="mt-2 whitespace-pre-line text-[11px] leading-[1.6] text-[var(--color-danger)]">
              {t("mixedTypeWarning")}
            </p>
          )}

          {error && (
            <p className="mt-2 whitespace-pre-line text-[11px] leading-[1.6] text-[var(--color-danger)]">
              {error}
            </p>
          )}
        </div>

        {/* Conversion Flow */}
        <div
          className="
            relative flex flex-col items-center justify-center gap-5 self-center

            max-[980px]:order-1
          "
        >
          <div className="flex items-center justify-center gap-2">
            <label htmlFor="format" className="sr-only">
              {t("outputFormat")}
            </label>

            {locale === "en" && (
              <span className="whitespace-nowrap text-lg font-bold text-[var(--color-ink)]">
                Convert to
              </span>
            )}

            <FormatDropdown
              value={convertedFormat}
              options={availableOutputFormats}
              disabled={sourceFiles.length === 0 || isMixedMediaType}
              onChange={handleFormatChange}
            />

            {locale !== "en" && (
              <span className="whitespace-nowrap text-lg font-bold text-[var(--color-ink)]">
                に変換
              </span>
            )}
          </div>

          {isConverting ? (
            <button
              type="button"
              className="
                min-w-42
                cursor-pointer
                rounded-xl
                border border-[var(--color-danger)]
                bg-white
                px-6 py-3
                text-lg font-bold
                text-[var(--color-danger)]
                transition duration-200
                hover:bg-[var(--color-accent-soft)]
              "
              onClick={cancelConversion}
            >
              {t("cancel")}
            </button>
          ) : (
            <button
              type="button"
              className="
                min-w-42
                cursor-pointer
                rounded-xl
                border-0
                bg-[var(--color-primary)]
                px-3.5 py-3.5
                text-lg font-bold
                text-white
                shadow-[0_4px_12px_rgb(var(--color-primary-rgb)/0.28)]
                transition duration-200
                hover:-translate-y-px
                hover:bg-[var(--color-primary-hover)]
                disabled:cursor-not-allowed
                disabled:bg-[var(--color-neutral)]
                disabled:text-[var(--color-muted)]
                disabled:shadow-none
                disabled:transform-none
              "
              onClick={convertFiles}
              disabled={
                sourceFiles.length === 0 ||
                isMixedMediaType ||
                pdfPageRangeInvalid
              }
            >
              {conversionSettingsChanged
                ? t("reconvertChanged")
                : convertedResults.length > 0
                  ? t("convertAgain")
                  : t("convert")}
            </button>
          )}
          {isConverting && <ConversionProgress progress={conversionProgress} />}
        </div>

        {/* Output Panel */}
        <div
          className="
            flex min-h-90 flex-col
            rounded-2xl
            bg-[var(--color-secondary)]
            p-5

            max-[980px]:order-2
            max-[980px]:min-h-0
          "
        >
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--color-ink)]">
                {t("outputTitle")}
              </h2>
            </div>

            {convertedResults.length > 0 && (
              <span className="shrink-0 text-xs font-medium text-[var(--color-muted)]">
                {t("convertedCount", {
                  success: successfulConversionsCount,
                  total: convertedResults.length,
                })}
              </span>
            )}
          </div>

          {convertedResults.length === 0 ? (
            <div className="flex flex-1 min-h-60 flex-col items-center justify-center rounded-xl bg-white/70 p-6 text-center text-[var(--color-muted)]">
              <span
                className="
                  grid size-12 place-items-center
                  rounded-xl
                  text-[var(--color-muted)]
                "
              >
                <img src={FileIcon} className="size-10" alt="" />
              </span>

              <strong
                className="
                  mt-3.5 mb-1
                  max-w-full
                  overflow-hidden
                  text-ellipsis
                  whitespace-nowrap
                  text-sm
                  text-[var(--color-ink)]
                "
              >
                {t("noOutput")}
              </strong>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between min-h-0">
              <div className="-m-1 max-h-64 w-full overflow-y-auto p-1 pr-1.5">
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {convertedResults.map((res) => (
                    <li
                      key={res.id}
                      className="flex flex-col rounded-xl bg-white/90 p-2 text-xs shadow-[0_2px_8px_rgb(var(--color-ink-rgb)/0.12)] transition-shadow hover:shadow-[0_4px_12px_rgb(var(--color-ink-rgb)/0.16)]"
                    >
                      {res.convertedFilePath ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setModalItem({
                                path: res.convertedFilePath ?? "",
                                format:
                                  res.convertedFileFormat ?? convertedFormat,
                                title: res.convertedFileName || "",
                              })
                            }
                            className="group relative aspect-square w-full cursor-pointer overflow-hidden rounded-lg bg-[var(--color-secondary)] [&_img]:size-full [&_img]:object-cover [&_video]:size-full [&_video]:object-cover"
                            title={t("clickToEnlarge")}
                          >
                            <MediaPreview
                              path={res.convertedFilePath}
                              format={
                                res.convertedFileFormat ?? convertedFormat
                              }
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30 text-xs text-white opacity-0 transition group-hover:opacity-100">
                              🔍
                            </div>
                          </button>
                          <div
                            className="mt-1.5 truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium text-[var(--color-ink)]"
                            title={res.convertedFileName ?? ""}
                          >
                            {res.convertedFileName}
                          </div>
                          <button
                            type="button"
                            onClick={() => saveSingleFile(res)}
                            className="mt-1 w-full cursor-pointer rounded-md bg-[var(--color-primary)] px-2 py-2 text-[11px] font-bold text-white transition hover:bg-[var(--color-primary-hover)]"
                          >
                            {t("save")}
                          </button>
                        </>
                      ) : (
                        <div className="flex aspect-square items-center justify-center rounded-lg bg-[var(--color-danger-bg)] p-2 text-left text-[11px] text-[var(--color-danger)]">
                          <span>
                            ✕ {res.sourceName}: {res.error}
                          </span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {successfulConversionsCount > 0 && (
                <div className="mt-4 flex shrink-0 justify-end pt-2">
                  <button
                    type="button"
                    className="
                      cursor-pointer
                      rounded-lg
                      border-0
                      bg-[var(--color-primary)]
                      px-5 py-2
                      text-xs font-bold
                      text-white
                      transition duration-200
                      hover:bg-[var(--color-primary-hover)]
                    "
                    onClick={saveAllFiles}
                  >
                    {t("saveAll")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Details */}
      <footer
        className="
          mx-auto mb-6
          w-[min(1190px,calc(100%-80px))]
          overflow-hidden
          rounded-xl
          bg-[var(--color-secondary)]
          max-[980px]:w-[calc(100%-40px)]
        "
      >
        <button
          type="button"
          className="
            flex h-11 w-full cursor-pointer items-center
            border-0
            px-5
            text-left
            text-xs
            font-bold
            text-[var(--color-ink)]
            transition hover:bg-[var(--color-accent-soft)]
          "
          onClick={() => setDetailsOpen(!detailsOpen)}
          aria-expanded={detailsOpen}
        >
          <span
            className={[
              "mr-2.5 inline-block text-sm text-[var(--color-ink)] transition-transform",
              detailsOpen ? "rotate-0" : "rotate-180",
            ].join(" ")}
          >
            ⌃
          </span>
          {t("details")}
        </button>

        {detailsOpen && (
          <div className="px-6 py-5">
            {sourceFiles.length > 0 && !isAudioFormat(convertedFormat) ? (
              <div className="flex flex-col gap-5">
                {hasPdfSource && convertedFormat !== "PDF" && (
                  <>
                    <PdfToImageOptions
                      options={pdfInputOptions}
                      onChange={setPdfInputOptions}
                    />
                    <div className="h-px w-full bg-[var(--color-border)]" />
                  </>
                )}

                {sourceFiles.length > 1 &&
                  !allSourcesArePdf &&
                  convertedFormat !== "ICO" &&
                  convertedFormat !== "PDF" && (
                    <div className="flex flex-col gap-1.5 rounded-lg bg-white/80 p-3">
                      <span className="text-xs font-semibold text-[var(--color-ink)]">
                        {t("multipleResizeMode")}
                      </span>
                      <div className="flex items-center gap-4 text-xs text-[var(--color-muted)]">
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="radio"
                            name="resizeMode"
                            value="individual"
                            checked={resizeMode === "individual"}
                            onChange={() => setResizeMode("individual")}
                            className="accent-[var(--color-primary)]"
                          />
                          {t("resizeIndividual")}
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="radio"
                            name="resizeMode"
                            value="uniform"
                            checked={resizeMode === "uniform"}
                            onChange={() => setResizeMode("uniform")}
                            className="accent-[var(--color-primary)]"
                          />
                          {t("resizeUniform")}
                        </label>
                      </div>
                    </div>
                  )}

                {/* ICO以外で「単一ファイル」または「最初のファイルの縦横比に固定」が選ばれている場合のみ標準リサイズオプションを表示 */}
                {/* PDF のみの場合は解像度設定でサイズを決める */}
                {convertedFormat !== "ICO" &&
                  convertedFormat !== "PDF" &&
                  !allSourcesArePdf &&
                  (sourceFiles.length <= 1 || resizeMode === "uniform") && (
                    <ResizeOptions
                      dimensions={mediaDimensions}
                      aspectRatioLocked={aspectRatioLocked}
                      antiAliasing={antiAliasing}
                      width={resizeWidth}
                      height={resizeHeight}
                      isLoading={isProbingDimensions}
                      error={dimensionProbeError}
                      onAspectRatioLockedChange={handleAspectRatioLockedChange}
                      onAntiAliasingChange={setAntiAliasing}
                      onWidthChange={handleResizeWidthChange}
                      onHeightChange={handleResizeHeightChange}
                    />
                  )}

                {convertedFormat !== "ICO" &&
                  convertedFormat !== "PDF" &&
                  !allSourcesArePdf && (
                    <div className="h-px w-full bg-[var(--color-border)]" />
                  )}

                {convertedFormat === "PDF" ? (
                  <PdfOptions options={pdfOptions} onChange={setPdfOptions} />
                ) : IMAGE_FORMATS.includes(convertedFormat as ImageFormat) ? (
                  <ImageOptions
                    format={convertedFormat as ImageFormat}
                    sourceFormat={sourceFiles[0]?.format ?? null}
                    pngCompressionLevel={pngCompressionLevel}
                    onPngCompressionLevelChange={setPngCompressionLevel}
                    jpegQV={jpegQV}
                    onJpegQVChange={setJpegQV}
                    webpQV={webpQV}
                    onWebpQVChange={setWebpQV}
                    avifQuality={avifQuality}
                    onAvifQualityChange={setAvifQuality}
                    avifSpeed={avifSpeed}
                    onAvifSpeedChange={setAvifSpeed}
                    gifFPS={gifFPS}
                    onGifFPSChange={setGifFPS}
                    gifMaxColors={gifMaxColors}
                    onGifMaxColorsChange={setGifMaxColors}
                    bmpBitDepth={bmpBitDepth}
                    onBmpBitDepthChange={setBmpBitDepth}
                    bmpCompression={bmpCompression}
                    onBmpCompressionChange={setBmpCompression}
                    icoSizes={icoSizes}
                    onIcoSizesChange={setIcoSizes}
                    icoFitMode={icoFitMode}
                    onIcoFitModeChange={setIcoFitMode}
                  />
                ) : (
                  <VideoOptions
                    format={convertedFormat as VideoFormat}
                    videoCrf={videoCrf}
                    onVideoCrfChange={setVideoCrf}
                    webmCrf={webmCrf}
                    onWebmCrfChange={setWebmCrf}
                    aviQV={aviQV}
                    onAviQVChange={setAviQV}
                    loopCount={videoLoopCount}
                    onLoopCountChange={setVideoLoopCount}
                    isGifSource={sourceFiles[0]?.format === "GIF"}
                  />
                )}
              </div>
            ) : isAudioFormat(convertedFormat) ? (
              <AudioOptions
                format={convertedFormat}
                options={audioCompression}
                onChange={setAudioCompression}
              />
            ) : (
              <p className="text-xs text-[var(--color-muted)]">
                {sourceFiles.length > 0
                  ? t("noOptions")
                  : t("chooseForOptions")}
              </p>
            )}
          </div>
        )}
      </footer>

      {/* Footer */}
      {!isTauri() && <WebDownloadGuide locale={locale} />}
      <Footer />

      {/* Media Modal */}
      <MediaModal
        isOpen={Boolean(modalItem)}
        onClose={() => setModalItem(null)}
        path={modalItem?.path ?? null}
        format={modalItem?.format ?? null}
        title={modalItem?.title}
      />
    </main>
  );
}

export default App;
