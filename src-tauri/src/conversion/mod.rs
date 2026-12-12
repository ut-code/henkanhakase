mod error;
mod ffmpeg;
mod heic;
mod progress;
mod types;

use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use tauri::{AppHandle, Emitter};
use tauri_plugin_shell::ShellExt;

pub use error::{ApiError, ConversionError, ErrorCode};
use progress::{percentage, ConversionProgress};
use types::FileFormat;

pub use types::{ConversionRequest, MediaDimensions, MediaProbeRequest};

/// 同梱する FFmpeg の sidecar 名。Linux の .deb では /usr/bin に置かれるため、
/// ディストリビューションの ffmpeg パッケージとぶつからない名前にする
const FFMPEG_SIDECAR: &str = "henkanhakase-ffmpeg";

/// 指定された一時ファイルを明示的に削除する関数
pub fn remove_temp_file(path_str: &str) {
    let path = PathBuf::from(path_str);
    let temp_dir = std::env::temp_dir().join("henkanhakase");

    // セキュリティ対策: 作成した一時ディレクトリ配下のファイルのみ削除を許可
    if path.starts_with(&temp_dir) && path.exists() {
        let _ = fs::remove_file(path);
    }
}

/// アプリ起動時などに一時ディレクトリ内をすべて破棄・再作成する関数
pub fn cleanup_temp_dir() {
    let temp_dir = std::env::temp_dir().join("henkanhakase");
    if temp_dir.exists() {
        let _ = fs::remove_dir_all(&temp_dir);
    }
}

pub async fn convert(
    app: &AppHandle,
    request: ConversionRequest,
    cancel_flag: Arc<AtomicBool>,
) -> Result<String, ConversionError> {
    let input_path = PathBuf::from(&request.input_path);
    if !input_path.exists() {
        return Err(ConversionError::new(ErrorCode::InputFileNotFound));
    }

    let temp_dir = std::env::temp_dir().join("henkanhakase");
    fs::create_dir_all(&temp_dir)
        .map_err(|_| ConversionError::new(ErrorCode::TempDirCreationFailed))?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| ConversionError::new(ErrorCode::TimestampFetchFailed))?
        .as_nanos();

    // 出力パスを一度普通の PathBuf として保持
    let target_path = temp_dir.join(format!(
        "{}_{}.{}",
        request.stem,
        timestamp,
        request.output_format.extension()
    ));

    // キャンセル時や失敗時に削除されるよう TempFile ガードを作成
    let output_file = TempFile::new(target_path);

    let emit_progress = |progress, state| {
        let _ = app.emit(
            "conversion-progress",
            ConversionProgress {
                conversion_id: request.conversion_id.clone(),
                progress,
                state,
            },
        );
    };

    // HEIC入力処理の判定
    if request.input_format == FileFormat::Heic
        && matches!(
            request.output_format,
            FileFormat::Png | FileFormat::Jpeg | FileFormat::Webp
        )
    {
        emit_progress(Some(10), "running");

        if cancel_flag.load(Ordering::Relaxed) {
            return Err(ConversionError::new(ErrorCode::ConversionCancelled));
        }

        // HEICの変換を実行
        heic::convert_heic(
            &input_path,
            output_file.path(),
            request.output_format,
            &request.options,
        )?;

        if cancel_flag.load(Ordering::Relaxed) {
            return Err(ConversionError::new(ErrorCode::ConversionCancelled));
        }

        if !output_file.path().exists() {
            return Err(ConversionError::new(ErrorCode::OutputFileNotGenerated));
        }

        let final_path = output_file.disarm();
        emit_progress(Some(100), "completed");
        return Ok(final_path.to_string_lossy().into_owned());
    }

    // HEIC から {PNG, JPEG, WebP} 以外への変換を行う場合、まず一時ファイルとして PNG に変換する
    let (effective_input_path, effective_input_format, _tmp_png_guard) =
        if request.input_format == FileFormat::Heic {
            let tmp_png_path = temp_dir.join(format!("tmp_heic_converted_{}.png", timestamp));
            let tmp_png_file = TempFile::new(tmp_png_path);

            heic::convert_heic(
                &input_path,
                tmp_png_file.path(),
                FileFormat::Png,
                &types::ConversionOptions::default(),
            )?;

            let path_buf = tmp_png_file.path().to_path_buf();
            (path_buf, FileFormat::Png, Some(tmp_png_file))
        } else {
            (input_path.clone(), request.input_format, None)
        };

    let audio_stream_index = if effective_input_format.is_video()
        && (request.output_format.is_audio() || request.output_format.is_video())
    {
        probe_audio_stream_index(app, &effective_input_path).await?
    } else {
        None
    };

    if effective_input_format.is_video()
        && request.output_format.is_audio()
        && audio_stream_index.is_none()
    {
        return Err(ConversionError::with_detail(
            ErrorCode::ConversionFailed,
            "入力動画にデコード可能な音声ストリームがありません。無音の動画である可能性があります。"
        ));
    }

    let mut duration_ms = request
        .duration_ms
        .or(probe_duration_ms(app, &effective_input_path).await);

    // ★ 追加: GIFから動画への変換時、ループ回数が指定されていれば総再生時間を補正する
    if request.input_format == FileFormat::Gif && request.output_format.is_video() {
        if let Some(loop_count) = request.options.loop_count {
            if let Some(dur) = duration_ms {
                duration_ms = Some(dur * loop_count as u64);
            }
        }
    }

    let args = ffmpeg::build_args(
        &effective_input_path,
        output_file.path(),
        effective_input_format,
        request.output_format,
        &request.options,
        audio_stream_index,
    )
    .map_err(|_| ConversionError::new(ErrorCode::InvalidOptions))?;

    println!("FFmpeg command: ffmpeg {}", args.join(" "));

    emit_progress(None, "running");

    let (mut rx, child) = app
        .shell()
        .sidecar(FFMPEG_SIDECAR)
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegUnavailable))?
        .args(args)
        .spawn()
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegStartFailed))?;

    let mut ffmpeg_stderr = String::new();

    loop {
        if cancel_flag.load(Ordering::Relaxed) {
            let _ = child.kill();
            return Err(ConversionError::new(ErrorCode::ConversionCancelled));
        }

        if let Ok(Some(event)) = tokio::time::timeout(Duration::from_millis(100), rx.recv()).await {
            match event {
                tauri_plugin_shell::process::CommandEvent::Stdout(bytes) => {
                    if let Ok(output) = std::str::from_utf8(&bytes) {
                        for line in output.lines() {
                            if let Some(progress) = percentage(line.trim(), duration_ms) {
                                emit_progress(Some(progress), "running");
                            }
                        }
                    }
                }
                tauri_plugin_shell::process::CommandEvent::Stderr(bytes) => {
                    if let Ok(output) = std::str::from_utf8(&bytes) {
                        for line in output.lines() {
                            ffmpeg_stderr.push_str(line);
                            ffmpeg_stderr.push('\n');
                            // Keep only the end of stderr, where the actual failure is reported.
                            if ffmpeg_stderr.len() > 4096 {
                                ffmpeg_stderr = ffmpeg_stderr
                                    .chars()
                                    .skip(ffmpeg_stderr.chars().count() - 4096)
                                    .collect();
                            }
                        }
                    }
                }
                tauri_plugin_shell::process::CommandEvent::Terminated(payload) => {
                    if payload.code != Some(0) {
                        let detail = ffmpeg_stderr
                            .trim()
                            .lines()
                            .rev()
                            .take(12)
                            .collect::<Vec<_>>();
                        let detail = detail.into_iter().rev().collect::<Vec<_>>().join("\n");
                        if detail.is_empty() {
                            return Err(ConversionError::new(ErrorCode::ConversionFailed));
                        }
                        return Err(ConversionError::with_detail(
                            ErrorCode::ConversionFailed,
                            detail,
                        ));
                    }
                    break;
                }
                _ => {}
            }
        }
    }

    if !output_file.path().exists() {
        return Err(ConversionError::new(ErrorCode::OutputFileNotGenerated));
    }

    // 正常終了した場合のみ disarm してパスを確定・保持する
    let final_path = output_file.disarm();
    emit_progress(Some(100), "completed");
    Ok(final_path.to_string_lossy().into_owned())
}

async fn probe_duration_ms(app: &AppHandle, input_path: &Path) -> Option<u64> {
    let output = app
        .shell()
        .sidecar(FFMPEG_SIDECAR)
        .ok()?
        .args([
            "-hide_banner".into(),
            "-i".into(),
            input_path.to_string_lossy().into_owned(),
        ])
        .output()
        .await
        .ok()?;
    parse_duration_ms(&String::from_utf8_lossy(&output.stderr))
}

async fn probe_audio_stream_index(
    app: &AppHandle,
    input_path: &Path,
) -> Result<Option<usize>, ConversionError> {
    let output = app
        .shell()
        .sidecar(FFMPEG_SIDECAR)
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegUnavailable))?
        .args([
            "-hide_banner".into(),
            "-i".into(),
            input_path.to_string_lossy().into_owned(),
        ])
        .output()
        .await
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegStartFailed))?;

    Ok(parse_audio_stream_index(&String::from_utf8_lossy(
        &output.stderr,
    )))
}

fn parse_audio_stream_index(output: &str) -> Option<usize> {
    output.lines().find_map(|line| {
        let stream = line.split_once("Stream #0:")?.1;
        let index_end = stream.find(|ch: char| !ch.is_ascii_digit())?;
        let index = stream[..index_end].parse().ok()?;
        let audio = stream[index_end..].split_once("Audio:")?.1.trim();
        let codec = audio
            .split(|ch: char| ch == ',' || ch.is_whitespace())
            .next()?;

        (codec != "none").then_some(index)
    })
}

fn parse_duration_ms(output: &str) -> Option<u64> {
    let value = output.split("Duration: ").nth(1)?.split(',').next()?.trim();
    let mut fields = value.split(':');
    let hours = fields.next()?.parse::<u64>().ok()?;
    let minutes = fields.next()?.parse::<u64>().ok()?;
    let seconds = fields.next()?.parse::<f64>().ok()?;
    Some(((hours * 3_600 + minutes * 60) as f64 * 1_000.0 + seconds * 1_000.0).round() as u64)
}

pub async fn probe_dimensions(
    app: &AppHandle,
    request: MediaProbeRequest,
) -> Result<MediaDimensions, ConversionError> {
    let input_path = PathBuf::from(&request.input_path);
    if !input_path.exists() {
        return Err(ConversionError::new(ErrorCode::InputFileNotFound));
    }

    // HEIC形式の場合は dedicated モジュールで解析
    if request.input_format == FileFormat::Heic {
        return heic::probe_heic_dimensions(&input_path);
    }

    let temp_dir = std::env::temp_dir().join("henkanhakase");
    fs::create_dir_all(&temp_dir)
        .map_err(|_| ConversionError::new(ErrorCode::TempDirCreationFailed))?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| ConversionError::new(ErrorCode::TimestampFetchFailed))?
        .as_nanos();

    let probe_file = TempFile::new(temp_dir.join(format!("probe_{}.png", timestamp)));

    let output = app
        .shell()
        .sidecar(FFMPEG_SIDECAR)
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegUnavailable))?
        .args([
            "-y".to_string(),
            "-i".to_string(),
            input_path.to_string_lossy().into_owned(),
            "-frames:v".to_string(),
            "1".to_string(),
            "-f".to_string(),
            "image2pipe".to_string(),
            "-vcodec".to_string(),
            "png".to_string(),
            probe_file.path().to_string_lossy().into_owned(),
        ])
        .output()
        .await
        .map_err(|_| ConversionError::new(ErrorCode::ProbeFailed))?;

    if !output.status.success() {
        return Err(ConversionError::new(ErrorCode::ProbeFailed));
    }

    let probe_data =
        fs::read(probe_file.path()).map_err(|_| ConversionError::new(ErrorCode::ProbeFailed))?;

    parse_png_dimensions(&probe_data)
}

pub async fn generate_thumbnail(
    app: &AppHandle,
    request: MediaProbeRequest,
) -> Result<Vec<u8>, ConversionError> {
    let input_path = PathBuf::from(&request.input_path);
    if !input_path.exists() {
        return Err(ConversionError::new(ErrorCode::InputFileNotFound));
    }

    // HEIC形式の場合は専用のサムネイル生成ロジックを呼び出す
    if request.input_format == FileFormat::Heic {
        return heic::generate_heic_thumbnail(&input_path);
    }

    let temp_dir = std::env::temp_dir().join("henkanhakase");
    fs::create_dir_all(&temp_dir)
        .map_err(|_| ConversionError::new(ErrorCode::TempDirCreationFailed))?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| ConversionError::new(ErrorCode::TimestampFetchFailed))?
        .as_nanos();

    let is_gif = request.input_format == FileFormat::Gif;
    let thumbnail_file = TempFile::new(temp_dir.join(format!(
        "thumbnail_{}.{}",
        timestamp,
        if is_gif { "png" } else { "jpg" }
    )));

    let mut args = vec![
        "-y".to_string(),
        "-i".to_string(),
        input_path.to_string_lossy().into_owned(),
        "-an".to_string(),
        "-vf".to_string(),
        "thumbnail=30,scale=iw*sar:ih,setsar=1,scale=640:640:force_original_aspect_ratio=decrease"
            .to_string(),
        "-frames:v".to_string(),
        "1".to_string(),
        "-update".to_string(),
        "1".to_string(),
    ];
    if !is_gif {
        args.extend(["-q:v".to_string(), "4".to_string()]);
    }
    args.push(thumbnail_file.path().to_string_lossy().into_owned());

    let output = app
        .shell()
        .sidecar(FFMPEG_SIDECAR)
        .map_err(|_| ConversionError::new(ErrorCode::FfmpegUnavailable))?
        .args(args)
        .output()
        .await
        .map_err(|_| ConversionError::new(ErrorCode::ThumbnailFailed))?;

    if !output.status.success() {
        return Err(ConversionError::new(ErrorCode::ThumbnailFailed));
    }

    fs::read(thumbnail_file.path()).map_err(|_| ConversionError::new(ErrorCode::ThumbnailFailed))
}

fn parse_png_dimensions(data: &[u8]) -> Result<MediaDimensions, ConversionError> {
    const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

    if data.len() < 24 || &data[..8] != PNG_SIGNATURE || &data[12..16] != b"IHDR" {
        return Err(ConversionError::new(ErrorCode::ProbeFailed));
    }

    let width = u32::from_be_bytes(data[16..20].try_into().unwrap());
    let height = u32::from_be_bytes(data[20..24].try_into().unwrap());

    if width == 0 || height == 0 {
        return Err(ConversionError::new(ErrorCode::ProbeFailed));
    }

    Ok(MediaDimensions { width, height })
}

/// スコープを抜けた際（エラー時やキャンセル時含む）に一時ファイルを自動削除するRAIIガード
pub struct TempFile {
    path: PathBuf,
    keep: bool,
}

impl TempFile {
    pub fn new(path: PathBuf) -> Self {
        Self { path, keep: false }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn disarm(mut self) -> PathBuf {
        self.keep = true;
        self.path.clone()
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        if !self.keep && self.path.exists() {
            let _ = fs::remove_file(&self.path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::parse_audio_stream_index;

    #[test]
    fn skips_audio_streams_without_a_decoder() {
        let output = "\
      Stream #0:1: Audio: none, 0 channels
      Stream #0:2[0x3](und): Audio: aac (LC), 48000 Hz, stereo
      Stream #0:3[0x4](und): Data: none (mebx), 2 kb/s
    ";

        assert_eq!(parse_audio_stream_index(output), Some(2));
    }

    #[test]
    fn returns_none_when_no_decodable_audio_stream_exists() {
        let output = "\
      Stream #0:1: Audio: none, 0 channels
      Stream #0:2: Data: none
    ";

        assert_eq!(parse_audio_stream_index(output), None);
    }
}
