use hardcheck_core as core;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

/// Uruchamia ciężką pracę poza wątkiem interfejsu.
async fn blocking<F>(f: F) -> Result<Value, String>
where
    F: FnOnce() -> Result<Value, String> + Send + 'static,
{
    let r = tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?;
    r
}

#[tauri::command]
fn app_version() -> String {
    core::VERSION.to_string()
}

#[tauri::command]
async fn system_info() -> Result<Value, String> {
    blocking(core::system_info).await
}

#[tauri::command]
async fn disks() -> Result<Value, String> {
    blocking(core::disks).await
}

#[tauri::command]
async fn drives() -> Result<Value, String> {
    blocking(|| Ok(core::drives())).await
}

#[tauri::command]
async fn battery() -> Result<Value, String> {
    blocking(core::battery).await
}

#[tauri::command]
async fn ports_displays() -> Result<Value, String> {
    blocking(core::ports_displays).await
}

/// Dziennik zdarzeń, niebieskie ekrany i zrzuty pamięci (tylko odczyt).
#[tauri::command]
async fn events(days: u32) -> Result<Value, String> {
    blocking(move || core::events(days)).await
}

#[tauri::command]
async fn ram_test(mb: u64) -> Result<Value, String> {
    blocking(move || core::ram_test(mb)).await
}

#[tauri::command]
async fn disk_speed(dir: String, volume_id: String, size_mb: u64, confirmed: bool) -> Result<Value, String> {
    blocking(move || core::disk_speed(&dir, &volume_id, size_mb, confirmed)).await
}

/// Co sekundę wysyła zdarzenie "cpu-tick", na końcu zwraca podsumowanie.
#[tauri::command]
async fn cpu_stress(app: AppHandle, secs: u32, threads: usize) -> Result<Value, String> {
    blocking(move || {
        core::cpu_stress(secs, threads, |tick| {
            let _ = app.emit("cpu-tick", tick);
        })
    })
    .await
}

/// Przerywa trwający test CPU.
#[tauri::command]
fn cpu_stop() {
    core::CPU_CANCEL.store(true, std::sync::atomic::Ordering::Relaxed);
}

/// Otwiera adres z banera w domyślnej przeglądarce (tylko https).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") || url.contains(|c: char| c.is_whitespace() || c == '"') {
        return Err("zly adres".into());
    }
    #[cfg(windows)]
    let child = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn();
    #[cfg(not(windows))]
    let child = std::process::Command::new("xdg-open").arg(&url).spawn();
    child.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            app_version,
            system_info,
            disks,
            drives,
            battery,
            ports_displays,
            events,
            ram_test,
            disk_speed,
            cpu_stress,
            cpu_stop,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("błąd uruchamiania HardCheck");
}
