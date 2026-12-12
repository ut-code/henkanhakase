use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    ConversionCancelled,
    InvalidOptions,
    FfmpegUnavailable,
    FfmpegStartFailed,
    ConversionFailed,
    ProbeFailed,
    InputFileNotFound,
    TempDirCreationFailed,
    TimestampFetchFailed,
    OutputFileNotGenerated,
    ThumbnailFailed,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiError {
    pub code: ErrorCode,
    pub detail: Option<String>,
}

#[derive(Debug)]
pub struct ConversionError {
    pub code: ErrorCode,
    pub detail: Option<String>,
}

impl ConversionError {
    pub fn new(code: ErrorCode) -> Self {
        Self { code, detail: None }
    }

    pub fn with_detail(code: ErrorCode, detail: impl Into<String>) -> Self {
        Self {
            code,
            detail: Some(detail.into()),
        }
    }
}
impl From<ConversionError> for ApiError {
    fn from(error: ConversionError) -> Self {
        Self {
            code: error.code,
            detail: error.detail,
        }
    }
}
