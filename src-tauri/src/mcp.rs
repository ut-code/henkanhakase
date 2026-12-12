use crate::conversion::{
    self, ConversionOptions, ConversionRequest, FileFormat, MediaProbeRequest,
};
use rmcp::{
    handler::server::wrapper::Parameters,
    model::{CallToolResult, ContentBlock},
    tool, tool_router,
};
use schemars::JsonSchema;
use serde::Deserialize;
use std::{
    path::{Path, PathBuf},
    sync::{atomic::AtomicBool, Arc},
};
use tauri::AppHandle;

#[derive(Clone)]
pub struct DesktopMcpServer {
    app: AppHandle,
}

impl DesktopMcpServer {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

#[derive(Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
struct ProbeMediaParams {
    /// Absolute path of the input file.
    input_path: String,
    input_format: FileFormat,
}

#[derive(Clone, Copy, Deserialize, JsonSchema)]
enum OutputFormat {
    #[serde(rename = "png")]
    Png,
    #[serde(rename = "jpg", alias = "jpeg")]
    Jpeg,
    #[serde(rename = "webp")]
    Webp,
    #[serde(rename = "avif")]
    Avif,
    #[serde(rename = "gif")]
    Gif,
    #[serde(rename = "bmp")]
    Bmp,
    #[serde(rename = "ico")]
    Ico,
    #[serde(rename = "mp4")]
    Mp4,
    #[serde(rename = "webm")]
    Webm,
    #[serde(rename = "avi")]
    Avi,
    #[serde(rename = "mov")]
    Mov,
    #[serde(rename = "mp3")]
    Mp3,
    #[serde(rename = "m4a")]
    M4a,
    #[serde(rename = "aac")]
    Aac,
    #[serde(rename = "wav")]
    Wav,
    #[serde(rename = "aiff")]
    Aiff,
    #[serde(rename = "flac")]
    Flac,
    #[serde(rename = "wma")]
    Wma,
    #[serde(rename = "ogg")]
    Ogg,
    #[serde(rename = "opus")]
    Opus,
}

impl OutputFormat {
    fn file_format(self) -> FileFormat {
        match self {
            Self::Png => FileFormat::Png,
            Self::Jpeg => FileFormat::Jpeg,
            Self::Webp => FileFormat::Webp,
            Self::Avif => FileFormat::Avif,
            Self::Gif => FileFormat::Gif,
            Self::Bmp => FileFormat::Bmp,
            Self::Ico => FileFormat::Ico,
            Self::Mp4 => FileFormat::Mp4,
            Self::Webm => FileFormat::Webm,
            Self::Avi => FileFormat::Avi,
            Self::Mov => FileFormat::Mov,
            Self::Mp3 => FileFormat::Mp3,
            Self::M4a => FileFormat::M4a,
            Self::Aac => FileFormat::Aac,
            Self::Wav => FileFormat::Wav,
            Self::Aiff => FileFormat::Aiff,
            Self::Flac => FileFormat::Flac,
            Self::Wma => FileFormat::Wma,
            Self::Ogg => FileFormat::Ogg,
            Self::Opus => FileFormat::Opus,
        }
    }

    fn extension(self) -> &'static str {
        self.file_format().extension()
    }
}

#[derive(Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
struct ConvertFileParams {
    /// Absolute path of the input file.
    input_path: String,
    input_format: FileFormat,
    output_format: OutputFormat,
    /// Absolute path where the converted file will be created. Existing files are never replaced.
    output_path: String,
    #[serde(default)]
    options: ConversionOptions,
}

#[tool_router(server_handler)]
impl DesktopMcpServer {
    #[tool(
        description = "List file formats supported by the desktop conversion backend. SVG and PDF are handled by the UI and are not available through this MCP server."
    )]
    fn list_supported_formats(&self) -> String {
        serde_json::json!({
            "inputFormats": [
                "png", "jpg", "webp", "avif", "gif", "bmp", "ico", "heic",
                "mp4", "webm", "avi", "mov", "mp3", "m4a", "aac", "wav",
                "aiff", "flac", "wma", "ogg", "opus"
            ],
            "outputFormats": [
                "png", "jpg", "webp", "avif", "gif", "bmp", "ico",
                "mp4", "webm", "avi", "mov", "mp3", "m4a", "aac", "wav",
                "aiff", "flac", "wma", "ogg", "opus"
            ],
            "notes": [
                "HEIC is supported as input but not output.",
                "SVG input and PDF output are not available through the desktop backend MCP tools."
            ]
        })
        .to_string()
    }

    #[tool(
        description = "Read the pixel dimensions of an image or video file. Provide an absolute path and the input format."
    )]
    async fn probe_media(
        &self,
        Parameters(params): Parameters<ProbeMediaParams>,
    ) -> CallToolResult {
        let request = MediaProbeRequest {
            input_path: params.input_path,
            input_format: params.input_format,
        };
        match conversion::probe_dimensions(&self.app, request).await {
            Ok(dimensions) => match serde_json::to_string(&dimensions) {
                Ok(json) => CallToolResult::success(vec![ContentBlock::text(json)]),
                Err(error) => tool_error(format!("Could not encode media dimensions: {error}")),
            },
            Err(error) => tool_error(format!("Media probe failed: {:?}", error.code)),
        }
    }

    #[tool(
        description = "Convert a local media file using the desktop app's bundled FFmpeg and HEIC decoder. Uses absolute paths; the output file must not already exist. SVG input and PDF output are not supported."
    )]
    async fn convert_file(
        &self,
        Parameters(params): Parameters<ConvertFileParams>,
    ) -> CallToolResult {
        match self.convert(params).await {
            Ok(result) => CallToolResult::success(vec![ContentBlock::text(result)]),
            Err(error) => tool_error(error),
        }
    }
}

impl DesktopMcpServer {
    async fn convert(&self, params: ConvertFileParams) -> Result<String, String> {
        let input_path = PathBuf::from(&params.input_path);
        let output_path = PathBuf::from(&params.output_path);
        if !input_path.is_absolute() || !output_path.is_absolute() {
            return Err("inputPath and outputPath must be absolute paths".into());
        }
        if output_path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_none_or(|extension| {
                !extension.eq_ignore_ascii_case(params.output_format.extension())
            })
        {
            return Err(format!(
                "outputPath must use the .{} extension",
                params.output_format.extension()
            ));
        }

        let input_path = std::fs::canonicalize(&input_path)
            .map_err(|error| format!("Could not access inputPath: {error}"))?;
        let output_name = output_path
            .file_name()
            .ok_or_else(|| "outputPath must include a file name".to_string())?;
        let output_parent = output_path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .ok_or_else(|| "outputPath must have a parent directory".to_string())?;
        let output_parent = std::fs::canonicalize(output_parent)
            .map_err(|error| format!("Could not access output directory: {error}"))?;
        let output_path = output_parent.join(output_name);
        if input_path == output_path {
            return Err("inputPath and outputPath must refer to different files".into());
        }

        let stem = output_path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .ok_or_else(|| "outputPath must have a valid file name".to_string())?
            .to_string();
        let request = ConversionRequest {
            input_path: input_path.to_string_lossy().into_owned(),
            stem,
            conversion_id: "mcp".into(),
            duration_ms: None,
            input_format: params.input_format,
            output_format: params.output_format.file_format(),
            options: params.options,
        };
        let temporary_output =
            conversion::convert(&self.app, request, Arc::new(AtomicBool::new(false)))
                .await
                .map_err(|error| format!("Conversion failed: {:?}", error.code))?;

        let copy_result = copy_without_overwrite(Path::new(&temporary_output), &output_path).await;
        conversion::remove_temp_file(&temporary_output);
        copy_result?;

        Ok(serde_json::json!({
            "outputPath": output_path,
            "outputFormat": params.output_format.extension()
        })
        .to_string())
    }
}

async fn copy_without_overwrite(source: &Path, destination: &Path) -> Result<(), String> {
    use tokio::io::AsyncWriteExt;

    let mut output = tokio::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(destination)
        .await
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::AlreadyExists {
                format!("outputPath already exists: {}", destination.display())
            } else {
                format!("Could not create outputPath: {error}")
            }
        })?;

    let copy_result = async {
        let mut input = tokio::fs::File::open(source)
            .await
            .map_err(|error| format!("Could not read converted file: {error}"))?;
        tokio::io::copy(&mut input, &mut output)
            .await
            .map_err(|error| format!("Could not write outputPath: {error}"))?;
        output
            .flush()
            .await
            .map_err(|error| format!("Could not finish writing outputPath: {error}"))?;
        Ok(())
    }
    .await;

    if copy_result.is_err() {
        drop(output);
        if let Err(error) = tokio::fs::remove_file(destination).await {
            if error.kind() != std::io::ErrorKind::NotFound {
                return Err(format!(
                    "{copy_result:?}; could not remove partial output: {error}"
                ));
            }
        }
    }
    copy_result
}

fn tool_error(message: String) -> CallToolResult {
    CallToolResult::error(vec![ContentBlock::text(message)])
}
