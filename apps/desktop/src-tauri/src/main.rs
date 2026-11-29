// Desktop shell: a native window around the same packaged server used by the single
// executable (the "sim-server" sidecar). The shell picks a free local port, starts the
// sidecar with the bundled web app, waits until it answers, then points the window at it.
// Data stays in the same per-user folder the portable build uses (see apps/server/src/paths.ts),
// so both share history and settings. Closing the app stops the server.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent, Url};

struct Sidecar(Mutex<Option<Child>>);

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind("127.0.0.1:0")?.local_addr()?.port())
}

/// Tauri places external binaries next to the main executable, without the target triple.
fn sidecar_path() -> std::io::Result<PathBuf> {
    let exe = std::env::current_exe()?;
    let name = if cfg!(windows) { "sim-server.exe" } else { "sim-server" };
    Ok(exe.with_file_name(name))
}

fn spawn_server(app: &tauri::App, port: u16) -> Result<Child, Box<dyn std::error::Error>> {
    let web_dir = app.path().resource_dir()?.join("web");
    let mut cmd = Command::new(sidecar_path()?);
    cmd.env("PORT", port.to_string())
        .env("HOST", "127.0.0.1")
        .env("WEB_DIR", web_dir)
        .env("SIM_NO_OPEN", "1");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    Ok(cmd.spawn()?)
}

fn wait_until_listening(port: u16, timeout: Duration) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let start = Instant::now();
    while start.elapsed() < timeout {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    false
}

/// Replaces the loading text. `{:?}` yields a quoted, escaped string literal JS accepts.
fn show_error(window: &tauri::WebviewWindow, message: &str) {
    let _ = window.eval(&format!(
        "document.getElementById('msg').textContent = {message:?};"
    ));
}

fn main() {
    let app = tauri::Builder::default()
        .manage(Sidecar(Mutex::new(None)))
        .setup(|app| {
            let window = app.get_webview_window("main").expect("main window");
            let port = free_port()?;
            match spawn_server(app, port) {
                Ok(child) => *app.state::<Sidecar>().0.lock().unwrap() = Some(child),
                Err(err) => {
                    show_error(&window, &format!("Could not start the local server: {err}"));
                    return Ok(());
                }
            }
            std::thread::spawn(move || {
                if wait_until_listening(port, Duration::from_secs(30)) {
                    let url = Url::parse(&format!("http://127.0.0.1:{port}")).expect("valid url");
                    let _ = window.navigate(url);
                } else {
                    show_error(&window, "The local server did not start. Restart the app.");
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the app");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(mut child) = handle.state::<Sidecar>().0.lock().unwrap().take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    });
}
