mod conversion;
mod mcp;

use conversion::{ApiError, ConversionRequest, MediaDimensions, MediaProbeRequest};
use rmcp::ServiceExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{Manager, State, WindowEvent};

#[derive(Default)]
pub struct AppState {
    pub cancel_flag: Arc<AtomicBool>,
}

#[tauri::command]
async fn convert_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    request: ConversionRequest,
) -> Result<String, ApiError> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    conversion::convert(&app, request, state.cancel_flag.clone())
        .await
        .map_err(ApiError::from)
}

#[tauri::command]
fn cancel_conversion(state: State<'_, AppState>) {
    state.cancel_flag.store(true, Ordering::Relaxed);
}

#[tauri::command]
async fn probe_media_dimensions(
    app: tauri::AppHandle,
    request: MediaProbeRequest,
) -> Result<MediaDimensions, ApiError> {
    conversion::probe_dimensions(&app, request)
        .await
        .map_err(ApiError::from)
}

#[tauri::command]
async fn generate_thumbnail(
    app: tauri::AppHandle,
    request: MediaProbeRequest,
) -> Result<Vec<u8>, ApiError> {
    conversion::generate_thumbnail(&app, request)
        .await
        .map_err(ApiError::from)
}

#[tauri::command]
fn create_temp_file_path(extension: String) -> Result<String, String> {
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    // 使用できる拡張子を制限する
    if !matches!(extension.as_str(), "png" | "pdf") {
        return Err("Unsupported temporary file extension".to_string());
    }

    let temp_dir = std::env::temp_dir().join("henkanhakase");

    fs::create_dir_all(&temp_dir).map_err(|e| format!("Failed to create temp directory: {e}"))?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| format!("Failed to get timestamp: {e}"))?
        .as_nanos();

    let path = temp_dir.join(format!(
        "svg_converted_{}_{}.{}",
        std::process::id(),
        timestamp,
        extension
    ));

    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn cleanup_temp_file(path: String) {
    conversion::remove_temp_file(&path);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mcp_mode = std::env::args().any(|arg| arg == "--mcp");
    let mcp_http_mode = std::env::args().any(|arg| arg == "--mcp-http");
    if !mcp_mode && !mcp_http_mode {
        // アプリ起動時に前回の古い一時ディレクトリを初期化・全削除
        conversion::cleanup_temp_dir();
    }

    tauri::Builder::default()
        .manage(AppState::default())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            if mcp_http_mode {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    use rmcp::transport::streamable_http_server::{
                        session::local::LocalSessionManager, StreamableHttpService,
                    };

                    let server_app_handle = app_handle.clone();
                    let service = StreamableHttpService::new(
                        move || Ok(mcp::DesktopMcpServer::new(server_app_handle.clone())),
                        LocalSessionManager::default().into(),
                        Default::default(),
                    );
                    let router = axum::Router::new().route_service("/mcp", service);
                    let listener = match tokio::net::TcpListener::bind("127.0.0.1:8000").await {
                        Ok(listener) => listener,
                        Err(error) => {
                            eprintln!("Failed to bind MCP HTTP server: {error}");
                            app_handle.exit(1);
                            return;
                        }
                    };
                    if let Err(error) = axum::serve(listener, router).await {
                        eprintln!("MCP HTTP server stopped with an error: {error}");
                        app_handle.exit(1);
                    }
                });
            } else if mcp_mode {
                let server = mcp::DesktopMcpServer::new(app.handle().clone());
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let exit_code = match server.serve(rmcp::transport::stdio()).await {
                        Ok(service) => match service.waiting().await {
                            Ok(_) => 0,
                            Err(error) => {
                                eprintln!("MCP server stopped with an error: {error}");
                                1
                            }
                        },
                        Err(error) => {
                            eprintln!("Failed to start MCP server: {error}");
                            1
                        }
                    };
                    app_handle.exit(exit_code);
                });
            } else if let Some(window) = app.get_webview_window("main") {
                window.show()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            convert_file,
            probe_media_dimensions,
            cancel_conversion,
            generate_thumbnail,
            create_temp_file_path,
            cleanup_temp_file
        ])
        // ウィンドウイベントの監視を追加（アプリ終了時に一時ディレクトリごと削除）
        .on_window_event(move |_window, event| {
            if !mcp_mode && !mcp_http_mode && matches!(event, WindowEvent::CloseRequested { .. }) {
                conversion::cleanup_temp_dir();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
