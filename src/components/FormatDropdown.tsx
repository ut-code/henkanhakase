import { useState } from "react";
import AnimatedImageIcon from "../assets/animated-image.svg";
import AudioIcon from "../assets/audio.svg";
import ImageIcon from "../assets/image.svg";
import VideoIcon from "../assets/video.svg";
import type { Format, ImageFormat, VideoFormat } from "../formats";
import { IMAGE_FORMATS, VIDEO_FORMATS } from "../formats";
import { type Locale, useTranslation } from "../i18n";

export function FormatDropdown({
  value,
  options,
  disabled = false,
  onChange,
}: {
  value: Format;
  options: readonly Format[];
  disabled?: boolean;
  onChange: (value: Format) => void;
}) {
  const { locale } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [tooltipFormat, setTooltipFormat] = useState<Format | null>(null);

  const formatExplanations: Record<Format, Record<Locale, string>> = {
    PNG: {
      ja: "可逆圧縮により画質劣化がなく透過処理に対応。色数の多い写真等では容量が肥大化しやすい。輪郭の明瞭さが求められるロゴやイラスト、図表の保存に適している。",
      en: "Features lossless compression with no quality loss and supports transparency. File sizes can become large for complex images like photos. Best suited for logos, illustrations, and charts requiring crisp edges.",
    },
    JPEG: {
      ja: "高い圧縮率によりファイルサイズを大幅に削減でき再生互換性に優れる。非可逆圧縮のため保存時に劣化が生じ透過には非対応。写真の保存やWeb用画像に適している。",
      en: "Significantly reduces file sizes with high compression and excellent compatibility. Lossy compression causes degradation over saves, and transparency is not supported. Best suited for photographs and web images.",
    },
    WebP: {
      ja: "JPEGやPNGより高い圧縮効率を持ち透過やアニメーションにも対応。古いブラウザやレガシーソフトウェアでは非対応。Webサイトの表示速度向上を目的とした画像配置に適している。",
      en: "Offers higher compression efficiency than JPEG or PNG while supporting transparency and animation. May not be supported in older browsers or legacy software. Best suited for web images to improve loading speeds.",
    },
    GIF: {
      ja: "標準機能のみで簡易アニメーションを表示でき互換性が高い。最大256色に制限されグラデーションの再現性に劣る。短いループ画像や簡易アニメーションの共有に適している。",
      en: "Broadly compatible and displays simple animations natively without plugins. Limited to a maximum of 256 colors, making gradients appear degraded. Best suited for short looping animations and simple graphics.",
    },
    BMP: {
      ja: "主に非圧縮で画像データを保存するシンプルな画像フォーマット。画質の劣化が起こりにくい一方、ファイルサイズが非常に大きくなりやすい。Windows環境での画像処理や、単純なビットマップデータの保存に適している。",
      en: "A simple image format that primarily stores image data without compression. It avoids lossy quality degradation but tends to produce very large files. Well suited for Windows-based image processing and simple bitmap data storage.",
    },
    ICO: {
      ja: "複数のサイズや色深度のアイコン画像を1つのファイルに格納できるアイコン用フォーマット。Webサイトのファビコン（favicon）やWindowsアプリケーションのアイコンなどに利用される。",
      en: "An icon format that can store multiple images with different sizes and color depths in a single file. Commonly used for website favicons and Windows application icons.",
    },
    AVIF: {
      ja: "JPEGやPNGより高い圧縮効率を持ち、画質を保ちながらファイルサイズを大幅に削減しやすい。透過やHDR、アニメーションにも対応。古いブラウザやレガシーソフトウェアでは非対応の場合がある。JPEGやPNGをWeb向けに軽量化したい場合に適している。",
      en: "Offers higher compression efficiency than JPEG and PNG, making it possible to significantly reduce file sizes while maintaining image quality. Supports transparency, HDR, and animation. May not be supported by older browsers or legacy software. Best suited for reducing JPEG and PNG file sizes for web use.",
    },
    HEIC: {
      ja: "高い圧縮効率を持つApple系の画像フォーマット。対応する環境が限られるため、汎用的な共有にはPNGやJPEGへの変換が適している。",
      en: "An Apple-oriented image format with high compression efficiency. Support is limited, so PNG or JPEG is usually better for broad compatibility.",
    },
    SVG: {
      ja: "ベクター形式のため拡大・縮小しても画質が劣化せず、図形や文字を鮮明に表示できる。写真など複雑な画像の保存には適さない場合がある。ロゴやアイコン、イラストなど、拡大・縮小や編集が必要な画像に適している。",
      en: "As a vector format, it can be scaled without loss of quality and renders shapes and text sharply. It may be unsuitable for complex images such as photographs. Best suited for logos, icons, and illustrations that require scaling or editing.",
    },
    PDF: {
      ja: "文字や図表、画像などを1つの文書として保存でき、異なる環境でもレイアウトを維持しやすい。画像を含む場合はファイルサイズが大きくなることがある。文書や資料、印刷物など、レイアウトを保ったまま共有・配布したい場合に適している。",
      en: "Combines text, charts, and images into a single document while preserving layout across different environments. File sizes may increase when images are included. Best suited for documents, reports, and print materials that need to be shared or distributed with consistent formatting.",
    },
    MP4: {
      ja: "ほぼ全ての端末やブラウザで再生可能な互換性と高い圧縮効率を兼ね備える。コンテナ内のコーデック仕様に依存する。Web配信やSNS投稿、汎用的な動画共有に適している。",
      en: "Combines broad compatibility across almost all devices and browsers with high compression efficiency. Playback depends on internal codec support. Best suited for web streaming, social media, and general video sharing.",
    },
    WebM: {
      ja: "オープン規格でライセンス料が不要でありWeb環境での圧縮率と親和性に優れる。一部の動画編集ソフトや古い端末では非対応。Webサイト上の動画配置やHTML5配信に適している。",
      en: "A royalty-free open format optimized for web use with strong compression. Not supported by some older devices or traditional video editors. Best suited for web embedding and HTML5 video streaming.",
    },
    AVI: {
      ja: "古い規格との互換性が高く非圧縮データも扱える。ファイルサイズが大きくなりやすくストリーミング配信には不向き。古いWindows環境やレガシーソフトでの動画編集に適している。",
      en: "Offers high compatibility with legacy systems and supports uncompressed data. File sizes tend to be very large and unsuited for streaming. Best suited for editing and playback in legacy Windows environments.",
    },
    MOV: {
      ja: "Apple環境との親和性が高く高画質コーデックを扱えるため編集用途に適する。WindowsやAndroid環境での互換性に劣る場合がある。MacやiOS上での動画編集や中間素材の保存に適している。",
      en: "Highly integrated with the Apple ecosystem and supports high-quality codecs ideal for editing. Compatibility may be limited on Windows or Android without extra tools. Best suited for video editing and mastering on macOS and iOS.",
    },
    MP3: {
      ja: "再生機器やOSを選ばない高い互換性を持つ。非可逆圧縮による高音域の欠落があり後発規格より圧縮効率が劣る。端末を問わず再生・共有したい音楽や音声コンテンツに適している。",
      en: "Universally compatible across virtually all devices and operating systems. Lossy compression drops high frequencies and has lower efficiency than newer codecs. Best suited for music and audio playback across any device.",
    },
    M4A: {
      ja: "MP3より圧縮効率に優れ同一ビットレートで高品質を維持できる。古いオーディオ機器では認識されない場合がある。Apple製品での音楽管理やボイスメモの保存に適している。",
      en: "Delivers better compression efficiency and audio quality than MP3 at identical bitrates. May not be recognized by older audio players. Best suited for managing music libraries and voice memos on Apple devices.",
    },
    AAC: {
      ja: "MP3より圧縮効率が高く低容量でも音質を維持しやすい。非可逆圧縮のため音質劣化を完全に防ぐことはできない。動画の音声トラックや配信向けオーディオに適している。",
      en: "Provides higher compression efficiency than MP3, maintaining clear quality at lower bitrates. As lossy compression, it cannot retain perfect original fidelity. Best suited for video audio tracks and streaming services.",
    },
    WAV: {
      ja: "非圧縮のため音質の劣化が一切なく原音を忠実に保持できる。ファイルサイズが非常に大きい。音楽制作やナレーション録音、効果音などのマスター音源保存に適している。",
      en: "Uncompressed audio with zero quality loss, preserving the original recording faithfully. Results in very large file sizes. Best suited for music production, studio recording, and master sound effects.",
    },
    AIFF: {
      ja: "WAVと同様に非圧縮で原音を保持できApple環境との親和性が高い。容量が大きくWindows環境での互換性が劣る場合がある。Macでの音楽制作やスタジオ録音素材の管理に適している。",
      en: "Preserves uncompressed original audio equivalent to WAV with native Apple support. Large file sizes and potentially limited compatibility on Windows. Best suited for music production and studio masters on macOS.",
    },
    FLAC: {
      ja: "可逆圧縮により音質劣化なしでWAVの約半分程度に容量を削減できる。非可逆圧縮よりは容量が大きく一部機器で非対応。ハイレゾ音源やCD音源のアーカイブ保存に適している。",
      en: "Lossless compression that reduces file sizes by roughly half compared to WAV without quality loss. Larger than lossy formats and unsupported on some legacy devices. Best suited for archiving high-resolution and CD audio.",
    },
    WMA: {
      ja: "低ビットレートでも比較的音声を保持できWindows環境との親和性が高い。Apple製品をはじめ非Windows環境での互換性が低い。Windows環境や対応機器での音声管理に適している。",
      en: "Maintains relatively good audio quality at low bitrates with native Windows support. Low compatibility on non-Windows platforms like Apple products. Best suited for playback on Windows and supported in-car audio systems.",
    },
    OGG: {
      ja: "ライセンス料不要のオープン規格でありMP3より高効率。Apple製品などの標準環境では再生非対応。ゲーム開発への組み込み音源やオープンな配信環境に適している。",
      en: "A royalty-free open format offering higher compression efficiency than MP3. Lacks native playback support on Apple platforms. Best suited for video game audio assets and open-source streaming.",
    },
    OPUS: {
      ja: "低遅延かつ低ビットレートでも高い音声品質を維持できる。古い再生機器やソフトウェアでは非対応の場合がある。リアルタイム通話やボイスチャット、通話ログの保存に適している。",
      en: "Delivers low latency and exceptional voice quality even at very low bitrates. May not be supported by older media players and legacy software. Best suited for real-time voice chat, VoIP, and call recording.",
    },
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: ドロップダウンの外側クリックを検知するため
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setIsOpen(false);
          setTooltipFormat(null);
        }
      }}
    >
      <button
        type="button"
        id="format"
        disabled={disabled}
        onClick={() => {
          setIsOpen(!isOpen);
          setTooltipFormat(null);
        }}
        className="
          flex
          w-28
          cursor-pointer
          items-center
          justify-between
          rounded-xl
          border border-[var(--color-border)]
          bg-[var(--color-secondary)]
          px-3
          py-2
          text-lg
          font-bold
          text-[var(--color-ink)]
          outline-none
          transition duration-200
          hover:border-[var(--color-primary)]
          hover:bg-white
          focus:border-[var(--color-primary)]
          disabled:cursor-not-allowed
          disabled:border-[var(--color-border)]
          disabled:bg-[var(--color-secondary)]
          disabled:text-[var(--color-muted)]
          disabled:opacity-65
        "
      >
        <span>{value}</span>
        <svg
          className={`h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {isOpen && !disabled && (
        <>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: ドロップダウン外側クリック検出用バックドロップ */}
          <div
            className="fixed inset-0 z-10"
            role="presentation"
            onClick={() => {
              setIsOpen(false);
              setTooltipFormat(null);
            }}
          />
          <div
            role="listbox"
            className="
              absolute
              top-[calc(100%+6px)]
              left-0
              z-20
              min-w-full
              rounded-xl
              border border-[var(--color-border)]
              bg-[var(--color-secondary)]
              py-1.5
              shadow-[0_6px_18px_rgb(var(--color-ink-rgb)/0.1)]
            "
          >
            {options.map((item) => (
              <div
                key={item}
                className={`
                  group
                  relative
                  flex
                  w-full
                  items-center
                  justify-between
                  text-left
                  text-sm
                  font-semibold
                  transition-colors
                  hover:bg-white
                  hover:text-[var(--color-primary)]
                  ${
                    item === value
                      ? "bg-white text-[var(--color-primary)]"
                      : "text-[var(--color-ink)]"
                  }
                `}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={item === value}
                  onClick={() => {
                    onChange(item);
                    setIsOpen(false);
                    setTooltipFormat(null);
                  }}
                  className="flex-1 cursor-pointer py-2 pl-3 text-left outline-none"
                >
                  {item}
                </button>
                <button
                  type="button"
                  aria-label={
                    locale === "ja" ? `${item}の説明` : `${item} description`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setTooltipFormat(tooltipFormat === item ? null : item);
                  }}
                  className="mr-2.5 shrink-0 cursor-pointer p-0.5 outline-none"
                >
                  <img
                    src={
                      item === "GIF"
                        ? AnimatedImageIcon
                        : IMAGE_FORMATS.includes(item as ImageFormat)
                          ? ImageIcon
                          : VIDEO_FORMATS.includes(item as VideoFormat)
                            ? VideoIcon
                            : AudioIcon
                    }
                    alt=""
                    className="size-3.5 opacity-60 transition-opacity hover:opacity-100"
                  />
                </button>
                <div
                  className={`
                    pointer-events-none
                    absolute
                    left-[calc(100%+8px)]
                    top-1/2
                    z-30
                    w-56
                    -translate-y-1/2
                    rounded-xl
                    border border-[var(--color-border)]
                    bg-white
                    p-3
                    text-[11px]
                    font-normal
                    leading-relaxed
                    text-[var(--color-ink)]
                    shadow-[0_6px_18px_rgb(var(--color-ink-rgb)/0.1)]
                    ${
                      tooltipFormat === item
                        ? "block"
                        : "hidden group-hover:block"
                    }
                  `}
                >
                  <div className="absolute -left-1.25 top-1/2 size-2.5 -translate-y-1/2 rotate-45 border-b border-l border-[var(--color-border)] bg-white" />
                  {formatExplanations[item][locale]}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
