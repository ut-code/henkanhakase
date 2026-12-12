use std::path::Path;

use super::types::{ConversionOptions, FileFormat, IcoFitMode, ResizeFitMode};

// libx264 は GPL のため、LGPL 版の FFmpeg を同梱するビルド(Mac App Store 向けなど)では
// `lgpl-ffmpeg` feature を有効にして macOS 標準の VideoToolbox で H.264 にエンコードする
#[cfg(all(feature = "lgpl-ffmpeg", not(target_os = "macos")))]
compile_error!("`lgpl-ffmpeg` は VideoToolbox を使うため macOS 向けのビルドでのみ有効にできます");

/// H.264 のエンコーダ指定
fn h264_encoder_args() -> Vec<String> {
    if !cfg!(feature = "lgpl-ffmpeg") {
        return vec!["-c:v".into(), "libx264".into()];
    }
    // VideoToolbox は既定でハードウェアエンコーダ必須のため、使えない環境(仮想マシンなど)では
    // ソフトウェアエンコードに切り替える
    vec![
        "-c:v".into(),
        "h264_videotoolbox".into(),
        "-allow_sw".into(),
        "1".into(),
    ]
}

pub fn build_args(
    input_path: &Path,
    output_path: &Path,
    input_format: FileFormat,
    output_format: FileFormat,
    options: &ConversionOptions,
) -> Result<Vec<String>, String> {
    options.validate(output_format)?;
    if (input_format.is_video() || input_format == FileFormat::Gif)
        && output_format == FileFormat::Gif
    {
        return Ok(with_progress(build_video_or_gif_to_gif_args(
            input_path,
            output_path,
            options,
        )));
    }

    // GIF → 動画
    if input_format == FileFormat::Gif && output_format.is_video() {
        return Ok(with_progress(build_gif_to_video_args(
            input_path,
            output_path,
            output_format,
            options,
        )));
    }

    if input_format.is_video() && output_format.is_audio() {
        return Ok(with_progress(build_video_to_audio_args(
            input_path,
            output_path,
            options,
        )));
    }

    // 音声変換
    if output_format.is_audio() {
        return build_audio_args(input_path, output_path, output_format, options)
            .map(with_progress);
    }

    // ICOのマルチサイズ処理
    if output_format == FileFormat::Ico {
        if let Some(sizes) = &options.ico_sizes {
            if !sizes.is_empty() {
                return Ok(with_progress(build_ico_multi_size_args(
                    input_path,
                    output_path,
                    sizes,
                    options,
                )));
            }
        }
    }

    // 既存の変換はこれまでと同様 FFmpeg に任せる
    Ok(with_progress(build_default_args(
        input_path,
        output_path,
        output_format,
        options,
    )))
}

fn with_progress(mut args: Vec<String>) -> Vec<String> {
    args.splice(
        0..0,
        ["-progress".into(), "pipe:1".into(), "-nostats".into()],
    );
    args
}

fn build_ico_multi_size_args(
    input_path: &Path,
    output_path: &Path,
    sizes: &[u32],
    options: &ConversionOptions,
) -> Vec<String> {
    let mut args = vec!["-y".into(), "-i".into(), path_to_string(input_path)];

    let fit_mode = options.ico_fit_mode.unwrap_or(IcoFitMode::Pad);
    let flags = if options.anti_aliasing.unwrap_or(true) {
        "lanczos"
    } else {
        "neighbor"
    };

    let count = sizes.len();
    let split_outputs = (0..count)
        .map(|i| format!("[in{i}]"))
        .collect::<Vec<_>>()
        .join("");

    let mut filter_parts = vec![format!("split={count}{split_outputs}")];

    for (i, &s) in sizes.iter().enumerate() {
        let filter = match fit_mode {
            IcoFitMode::Pad => {
                format!(
                        "[in{i}]scale='if(gt(iw,ih),{s},-1)':'if(gt(iw,ih),-1,{s})':flags={flags},pad={s}:{s}:(ow-iw)/2:(oh-ih)/2:color=black@0.0,setsar=1[out{i}]",
                        s = s,
                        flags = flags,
                        i = i
                    )
            }
            IcoFitMode::Square => {
                format!("[in{i}]scale={s}:{s}:flags={flags},setsar=1[out{i}]")
            }
        };
        filter_parts.push(filter);
    }

    let filter_complex = filter_parts.join(";");
    args.extend(["-filter_complex".into(), filter_complex]);

    for i in 0..count {
        args.extend(["-map".into(), format!("[out{i}]")]);
    }

    args.push(path_to_string(output_path));
    args
}

fn build_default_args(
    input_path: &Path,
    output_path: &Path,
    output_format: FileFormat,
    options: &ConversionOptions,
) -> Vec<String> {
    let mut args = vec!["-y".into(), "-i".into(), path_to_string(input_path)];

    let mut scale_filter = build_scale_filter(
        options.width,
        options.height,
        output_format.is_video(),
        options.anti_aliasing.unwrap_or(true),
        options.resize_fit_mode,
    );

    // ICO形式でリサイズ明示がない場合、アスペクト比を維持して256px以内に収める自動フィルターを設定
    if output_format == FileFormat::Ico && scale_filter.is_none() {
        let flags = if options.anti_aliasing.unwrap_or(true) {
            "lanczos"
        } else {
            "neighbor"
        };
        scale_filter = Some(format!(
            "scale=min(256\\,iw):min(256\\,ih):force_original_aspect_ratio=decrease:flags={flags},setsar=1"
        ));
    }

    if let Some(scale) = scale_filter {
        args.extend(["-vf".into(), scale]);
    }

    if matches!(
        output_format,
        FileFormat::Png
            | FileFormat::Jpeg
            | FileFormat::Webp
            | FileFormat::Avif
            | FileFormat::Bmp
            | FileFormat::Ico
    ) {
        args.extend(["-frames:v".into(), "1".into()]);
    }

    if let Some(compression_level) = options.compression_level {
        args.extend(["-compression_level".into(), compression_level.to_string()]);
    }

    if let Some(q_v_jpeg) = options.q_v_jpeg {
        args.extend(["-q:v".into(), q_v_jpeg.to_string()]);
    }

    if let Some(q_v_webp) = options.q_v_webp {
        args.extend(["-q:v".into(), q_v_webp.to_string()]);
    }

    if output_format == FileFormat::Avif {
        args.extend(["-c:v".into(), "libaom-av1".into()]);
        if let Some(avif_quality) = options.avif_quality {
            args.extend([
                "-crf".into(),
                avif_quality.to_string(),
                "-b:v".into(),
                "0".into(),
            ]);
        }
        if let Some(avif_speed) = options.avif_speed {
            args.extend(["-cpu-used".into(), avif_speed.to_string()]);
        }
    }

    if output_format == FileFormat::Bmp {
        if let Some(bit_depth) = options.bmp_bit_depth {
            let pix_fmt = match bit_depth {
                1 => "monow",
                8 => "pal8",
                16 => "rgb555le",
                24 => "bgr24",
                32 => "bgra",
                _ => "bgr24",
            };
            args.extend(["-pix_fmt".into(), pix_fmt.into()]);
        }

        if let Some(compression) = options.bmp_compression {
            if compression {
                args.extend(["-compression_algo".into(), "rle".into()]);
            }
        }
    }

    if output_format.is_video() {
        append_video_output_options(&mut args, output_format);

        match output_format {
            FileFormat::Mp4 | FileFormat::Mov => {
                if let Some(crf) = options.crf {
                    args.extend(h264_quality_args(crf));
                }
            }

            FileFormat::Webm => {
                if let Some(crf_vp9) = options.crf_vp9 {
                    args.extend([
                        "-crf".into(),
                        crf_vp9.to_string(),
                        "-b:v".into(),
                        "0".into(),
                    ]);
                }
            }

            FileFormat::Avi => {
                if let Some(q_v_avi) = options.q_v_avi {
                    args.extend(["-q:v".into(), q_v_avi.to_string()]);
                }
            }

            _ => {}
        }
    }

    args.push(path_to_string(output_path));

    args
}

// ============================================================
// Audio
// ============================================================

fn build_audio_args(
    input_path: &Path,
    output_path: &Path,
    output_format: FileFormat,
    options: &ConversionOptions,
) -> Result<Vec<String>, String> {
    let mut args = vec!["-y".into(), "-i".into(), path_to_string(input_path)];

    let audio_options = options.audio.as_ref();

    match output_format {
        FileFormat::Mp3 => {
            args.extend(["-c:a".into(), "libmp3lame".into()]);

            if let Some(audio) = audio_options {
                args.extend(["-b:a".into(), audio.bitrate.as_str().into()]);

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::M4a => {
            args.extend(["-c:a".into(), "aac".into()]);

            if let Some(audio) = audio_options {
                args.extend(["-b:a".into(), audio.bitrate.as_str().into()]);

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Aac => {
            args.extend(["-c:a".into(), "aac".into()]);

            if let Some(audio) = audio_options {
                args.extend(["-b:a".into(), audio.bitrate.as_str().into()]);

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Flac => {
            args.extend(["-c:a".into(), "flac".into()]);

            if let Some(audio) = audio_options {
                if let Some(level) = audio.flac_compression_level {
                    args.extend(["-compression_level".into(), level.to_string()]);
                }

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Ogg => {
            args.extend(["-c:a".into(), "libvorbis".into()]);

            if let Some(audio) = audio_options {
                if let Some(quality) = audio.vorbis_quality {
                    args.extend(["-q:a".into(), quality.to_string()]);
                }

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Opus => {
            args.extend(["-c:a".into(), "libopus".into()]);

            if let Some(audio) = audio_options {
                args.extend(["-b:a".into(), audio.bitrate.as_str().into()]);

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Wma => {
            args.extend(["-c:a".into(), "wmav2".into()]);

            if let Some(audio) = audio_options {
                args.extend(["-b:a".into(), audio.bitrate.as_str().into()]);

                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Wav => {
            let bit_depth = audio_options
                .and_then(|audio| audio.pcm_bit_depth)
                .unwrap_or(16);

            let codec = match bit_depth {
                16 => "pcm_s16le",
                24 => "pcm_s24le",
                32 => "pcm_s32le",
                _ => {
                    return Err("WAV のPCMビット深度が不正です".into());
                }
            };

            args.extend(["-c:a".into(), codec.into()]);

            if let Some(audio) = audio_options {
                append_audio_common_options(&mut args, audio);
            }
        }

        FileFormat::Aiff => {
            let bit_depth = audio_options
                .and_then(|audio| audio.pcm_bit_depth)
                .unwrap_or(16);

            let codec = match bit_depth {
                16 => "pcm_s16be",
                24 => "pcm_s24be",
                32 => "pcm_s32be",
                _ => {
                    return Err("AIFF のPCMビット深度が不正です".into());
                }
            };

            args.extend(["-c:a".into(), codec.into()]);

            if let Some(audio) = audio_options {
                append_audio_common_options(&mut args, audio);
            }
        }

        _ => {
            return Err(format!(
                "音声出力形式としてサポートされていません: {:?}",
                output_format
            ));
        }
    }

    args.push(path_to_string(output_path));

    Ok(args)
}

/// MP3 / AAC / FLAC / Vorbis / Opus / PCM などに共通する
/// サンプルレート・チャンネル設定
fn append_audio_common_options(args: &mut Vec<String>, options: &super::types::AudioOptions) {
    if let Some(sample_rate) = options.sample_rate {
        if sample_rate > 0 {
            args.extend(["-ar".into(), sample_rate.to_string()]);
        }
    }

    if let Some(channels) = options.channels {
        if channels > 0 {
            args.extend(["-ac".into(), channels.to_string()]);
        }
    }
}

// ============================================================
// GIF
// ============================================================

fn build_video_or_gif_to_gif_args(
    input_path: &Path,
    output_path: &Path,
    options: &ConversionOptions,
) -> Vec<String> {
    let fps = options.fps.unwrap_or(15);

    let scale = build_scale_filter(
        options.width,
        options.height,
        false,
        options.anti_aliasing.unwrap_or(true),
        options.resize_fit_mode,
    )
    .unwrap_or_else(|| "scale=iw:ih:flags=lanczos".into());

    let filter = format!(
        "fps={fps},{scale},\
split[s0][s1];\
[s0]palettegen=max_colors={max_colors}:reserve_transparent=0[p];\
[s1][p]paletteuse",
        max_colors = options.max_colors.unwrap_or(256)
    );

    vec![
        "-y".into(),
        "-i".into(),
        path_to_string(input_path),
        "-filter_complex".into(),
        filter,
        path_to_string(output_path),
    ]
}

// ============================================================
// GIF → Video
// ============================================================

fn build_gif_to_video_args(
    input_path: &Path,
    output_path: &Path,
    output_format: FileFormat,
    options: &ConversionOptions,
) -> Vec<String> {
    let mut args = vec!["-y".into()];

    // -stream_loop は -i より前に挿入する必要がある
    if let Some(loop_count) = options.loop_count {
        if loop_count > 1 {
            // 再生回数 N 回に対して「追加ループ回数」は (N - 1)
            args.extend(["-stream_loop".into(), (loop_count - 1).to_string()]);
        }
    }

    // 入力ファイル指定
    args.extend(["-i".into(), path_to_string(input_path)]);

    if let Some(scale) = build_scale_filter(
        options.width,
        options.height,
        true,
        options.anti_aliasing.unwrap_or(true),
        options.resize_fit_mode,
    ) {
        args.extend(["-vf".into(), scale]);
    } else {
        // H.264 等で奇数サイズが問題になることがあるため、元寸法も偶数化する
        args.extend([
            "-vf".into(),
            "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,setsar=1".into(),
        ]);
    }

    if let Some(fps) = options.fps {
        args.push("-r".into());
        args.push(fps.to_string());
    }

    append_video_output_options(&mut args, output_format);

    args.push(path_to_string(output_path));

    args
}

fn build_video_to_audio_args(
    input_path: &Path,
    output_path: &Path,
    _options: &ConversionOptions, // 現時点では不使用だが、将来的にオーディオ変換オプションを追加するため引数として受け取る
) -> Vec<String> {
    let mut args = vec![
        "-y".into(),
        "-i".into(),
        path_to_string(input_path),
        "-vn".into(),
    ];

    args.push(path_to_string(output_path));

    args
}

fn append_video_output_options(args: &mut Vec<String>, format: FileFormat) {
    match format {
        FileFormat::Mp4 => {
            args.extend(h264_encoder_args());
            args.extend(["-pix_fmt".into(), "yuv420p".into()]);
        }

        FileFormat::Webm => {
            args.extend([
                "-c:v".into(),
                "libvpx-vp9".into(),
                "-pix_fmt".into(),
                "yuva420p".into(),
            ]);
        }

        FileFormat::Mov => {
            args.extend(h264_encoder_args());
            args.extend(["-pix_fmt".into(), "yuv420p".into()]);
        }

        FileFormat::Avi => {
            args.extend(["-c:v".into(), "mpeg4".into()]);
        }

        _ => {}
    }
}

/// H.264 の画質指定。UI では CRF(0〜51、小さいほど高画質)で受け取り、エンコーダに合わせて変換する
fn h264_quality_args(crf: u32) -> Vec<String> {
    if !cfg!(feature = "lgpl-ffmpeg") {
        return vec!["-crf".into(), crf.to_string()];
    }
    // VideoToolbox の固定画質モード(-q:v)は Apple Silicon でのみ使える。
    // Intel Mac ではエンコーダの既定のビットレートに任せる
    if cfg!(target_arch = "aarch64") {
        return vec!["-q:v".into(), crf_to_videotoolbox_quality(crf).to_string()];
    }
    vec![]
}

/// CRF(0〜51、小さいほど高画質)を VideoToolbox の -q:v(1〜100、大きいほど高画質)に変換する
fn crf_to_videotoolbox_quality(crf: u32) -> u32 {
    100 - crf.min(51) * 99 / 51
}

// ============================================================
// Utility
// ============================================================

fn build_scale_filter(
    width: Option<u32>,
    height: Option<u32>,
    require_even: bool,
    anti_aliasing: bool,
    fit_mode: ResizeFitMode,
) -> Option<String> {
    let flags = if anti_aliasing { "lanczos" } else { "neighbor" };
    let (Some(width), Some(height)) = (width, height) else {
        let scale = match (width, height) {
            (Some(width), None) => {
                let width = normalize_dimension(width, require_even);
                let height = if require_even { -2 } else { -1 }; // -1：縦横比を保って、指定された寸法からもう一方を計算する, - -2：同じように計算し、結果を偶数サイズにする
                Some(format!("scale={width}:{height}:flags={flags}"))
            }
            (None, Some(height)) => {
                let width = if require_even { -2 } else { -1 };
                let height = normalize_dimension(height, require_even);
                Some(format!("scale={width}:{height}:flags={flags}"))
            }
            _ => None,
        }?;
        return Some(format!("{scale},setsar=1"));
    };

    let width = normalize_dimension(width, require_even);
    let height = normalize_dimension(height, require_even);
    let scale = match fit_mode {
        ResizeFitMode::Stretch => format!("scale={width}:{height}:flags={flags}"),
        ResizeFitMode::Contain => format!(
            "scale={width}:{height}:force_original_aspect_ratio=decrease:flags={flags},pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=white"
        ),
        ResizeFitMode::Cover => format!(
            "scale={width}:{height}:force_original_aspect_ratio=increase:flags={flags},crop={width}:{height}"
        ),
    };

    Some(format!("{scale},setsar=1"))
}

fn normalize_dimension(value: u32, require_even: bool) -> u32 {
    if !require_even || value.is_multiple_of(2) {
        value
    } else {
        (value + 1).min(16384)
    }
}

fn path_to_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::{build_scale_filter, crf_to_videotoolbox_quality, ResizeFitMode};

    #[test]
    fn maps_crf_to_videotoolbox_quality() {
        assert_eq!(crf_to_videotoolbox_quality(0), 100);
        assert_eq!(crf_to_videotoolbox_quality(23), 56);
        assert_eq!(crf_to_videotoolbox_quality(51), 1);
    }

    #[test]
    fn uses_lanczos_when_anti_aliasing_is_enabled() {
        assert_eq!(
            build_scale_filter(Some(100), Some(100), false, true, ResizeFitMode::Stretch),
            Some("scale=100:100:flags=lanczos,setsar=1".into()),
        );
    }

    #[test]
    fn uses_nearest_neighbor_when_anti_aliasing_is_disabled() {
        assert_eq!(
            build_scale_filter(Some(100), Some(100), false, false, ResizeFitMode::Stretch),
            Some("scale=100:100:flags=neighbor,setsar=1".into()),
        );
    }

    #[test]
    fn adds_white_padding_for_contain_fit_mode() {
        assert_eq!(
            build_scale_filter(Some(160), Some(90), false, true, ResizeFitMode::Contain),
            Some("scale=160:90:force_original_aspect_ratio=decrease:flags=lanczos,pad=160:90:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1".into()),
        );
    }

    #[test]
    fn center_crops_for_cover_fit_mode() {
        assert_eq!(
            build_scale_filter(Some(160), Some(90), false, true, ResizeFitMode::Cover),
            Some("scale=160:90:force_original_aspect_ratio=increase:flags=lanczos,crop=160:90,setsar=1".into()),
        );
    }
}
