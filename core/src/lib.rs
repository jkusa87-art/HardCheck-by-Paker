//! hardcheck-core: odczyty i testy sprzętu, których nie widzi przeglądarka.
//! Funkcje zwracają `serde_json::Value`, żeby interfejs (JS) mógł je wyświetlić bez dodatkowych typów.
//! Odczyty z WMI/PowerShell działają tylko w Windows. Reszta (sysinfo, test RAM, CPU, dysku) jest wieloplatformowa.

use serde::Serialize;
use serde_json::{json, Value};
use std::fs::File;
mod disk_safety;
mod events;
mod gpu;
mod monitor;
pub use gpu::gpus;
pub use monitor::{monitor_delete, monitor_finish, monitor_read, monitor_run, monitor_sessions, monitor_stop};
pub use events::events;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use sysinfo::{Components, Disks, System};

pub const VERSION: &str = env!("CARGO_PKG_VERSION");

// ---------------------------------------------------------------- narzędzia

#[cfg(windows)]
fn no_window(cmd: &mut Command) -> &mut Command {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0800_0000) // CREATE_NO_WINDOW
}
#[cfg(not(windows))]
fn no_window(cmd: &mut Command) -> &mut Command {
    cmd
}

#[cfg(windows)]
fn run_ps(script: &str) -> Result<String, String> {
    let full = format!(
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; {script}"
    );
    let mut c = Command::new("powershell");
    c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", &full]);
    let out = no_window(&mut c).output().map_err(|e| format!("Nie udało się uruchomić PowerShell: {e}"))?;
    if !out.status.success() { return Err("PowerShell nie zakończył odczytu poprawnie.".into()); }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}
#[cfg(not(windows))]
fn run_ps(_script: &str) -> Result<String, String> {
    Err("Ten odczyt działa tylko w Windows.".into())
}

fn ps_json(script: &str) -> Result<Value, String> {
    let s = run_ps(script)?;
    if s.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_str(&s).map_err(|e| format!("Błąd odczytu danych z Windows: {e}"))
}

/// Pojedynczy obiekt albo tablica albo null -> wektor.
fn as_vec(v: Value) -> Vec<Value> {
    match v {
        Value::Null => vec![],
        Value::Array(a) => a,
        other => vec![other],
    }
}

fn num(v: &Value, key: &str) -> Option<f64> {
    v.get(key).and_then(|x| x.as_f64())
}

fn verdict_rank(v: &str) -> u8 {
    match v {
        "bad" => 3,
        "warn" => 2,
        "unknown" => 1,
        _ => 0,
    }
}
fn worse(a: &'static str, b: &'static str) -> &'static str {
    if verdict_rank(b) > verdict_rank(a) {
        b
    } else {
        a
    }
}

// ---------------------------------------------------------------- specyfikacja

pub fn system_info() -> Result<Value, String> {
    let mut sys = System::new_all();
    sys.refresh_all();
    let cpu = sys.cpus().first();
    let mut out = json!({
        "cpu": cpu.map(|c| c.brand().trim().to_string()),
        "cpuVendor": cpu.map(|c| c.vendor_id().to_string()),
        "coresPhysical": sys.physical_core_count(),
        "coresLogical": sys.cpus().len(),
        "ramTotalGB": (sys.total_memory() as f64 / 1_073_741_824.0 * 10.0).round() / 10.0,
        "os": System::long_os_version().or_else(System::name),
        "kernel": System::kernel_version(),
    });

    // Reszta z WMI (Windows). Brak danych nie jest błędem.
    let script = r#"
$cs=Get-CimInstance Win32_ComputerSystem; $bios=Get-CimInstance Win32_BIOS; $bb=Get-CimInstance Win32_BaseBoard; $os=Get-CimInstance Win32_OperatingSystem
$gpu=@(Get-CimInstance Win32_VideoController | % { [ordered]@{name=$_.Name;driver=$_.DriverVersion;vramGB=[math]::Round($_.AdapterRAM/1GB,1);mode=("{0}x{1} @ {2} Hz" -f $_.CurrentHorizontalResolution,$_.CurrentVerticalResolution,$_.CurrentRefreshRate)} })
$ram=@(Get-CimInstance Win32_PhysicalMemory | % { [ordered]@{slot=$_.DeviceLocator;gb=[math]::Round($_.Capacity/1GB,1);mhz=$_.Speed;maker=("$($_.Manufacturer)").Trim();part=("$($_.PartNumber)").Trim()} })
ConvertTo-Json -Depth 4 -Compress -InputObject ([ordered]@{
 maker=$cs.Manufacturer; model=$cs.Model; biosVersion=$bios.SMBIOSBIOSVersion; biosDate=("{0:yyyy-MM-dd}" -f $bios.ReleaseDate);
 serial=$bios.SerialNumber; board=("$($bb.Manufacturer) $($bb.Product)").Trim(); osInstall=("{0:yyyy-MM-dd}" -f $os.InstallDate);
 gpus=$gpu; ram=$ram })
"#;
    match ps_json(script) {
        Ok(Value::Object(m)) => {
            out["windows"] = Value::Object(m);
        }
        Ok(_) => {}
        Err(e) => out["windowsError"] = json!(e),
    }
    Ok(out)
}

// ---------------------------------------------------------------- dyski

fn find_smartctl() -> Option<String> {
    let candidates: Vec<String> = if cfg!(windows) {
        vec![r"C:\Program Files\smartmontools\bin\smartctl.exe".into(), r"C:\Program Files (x86)\smartmontools\bin\smartctl.exe".into()]
    } else { vec!["smartctl".into()] };
    for c in candidates {
        let mut cmd = Command::new(&c);
        cmd.arg("--version");
        if no_window(&mut cmd).output().map(|o| o.status.success()).unwrap_or(false) {
            return Some(c);
        }
    }
    None
}

fn smartctl_json(bin: &str, args: &[&str]) -> Option<Value> {
    let mut cmd = Command::new(bin);
    cmd.args(args);
    let out = no_window(&mut cmd).output().ok()?;
    // smartctl ustawia bity kodu wyjścia także przy poprawnym JSON, więc nie sprawdzamy statusu.
    serde_json::from_slice(&out.stdout).ok()
}

fn smart_summary(bin: &str, dev: &str) -> Option<Value> {
    let j = smartctl_json(bin, &["-a", "-j", dev])?;
    Some(smart_summary_json(&j, dev))
}

fn smart_summary_json(j: &Value, dev: &str) -> Value {
    let passed = j.pointer("/smart_status/passed").and_then(|v| v.as_bool());
    let mut attrs = serde_json::Map::new();
    if let Some(t) = j.pointer("/ata_smart_attributes/table").and_then(|v| v.as_array()) {
        for a in t {
            let id = a.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            if matches!(id, 5 | 9 | 12 | 177 | 187 | 188 | 194 | 196 | 197 | 198 | 199 | 231 | 233) {
                if let Some(raw) = a.pointer("/raw/value") {
                    attrs.insert(format!("{id} {}", a.get("name").and_then(|v| v.as_str()).unwrap_or("")), raw.clone());
                }
            }
        }
    }
    let nvme = j.get("nvme_smart_health_information_log").cloned();
    let mut warnings: Vec<String> = vec![];
    let mut verdict: &'static str = "ok";
    let command_error = j.pointer("/smartctl/exit_status").and_then(Value::as_u64).map_or(false, |code| code & 7 != 0);
    if passed.is_none() || command_error {
        warnings.push("Brak wiarygodnego statusu SMART (odczyt niepełny lub niedostępny).".into());
        verdict = "unknown";
    }
    if passed == Some(false) {
        warnings.push("SMART zgłasza awarię dysku (status FAILED).".into());
        verdict = "bad";
    }
    let attr = |p: &str| attrs.iter().find(|(k, _)| k.starts_with(p)).and_then(|(_, v)| v.as_u64());
    if let Some(v) = attr("5 ") {
        if v > 0 {
            warnings.push(format!("Przeniesione (reallocated) sektory: {v}. Dysk ma uszkodzone obszary."));
            verdict = worse(verdict, if v > 50 { "bad" } else { "warn" });
        }
    }
    for (p, label) in [("197", "Sektory oczekujące na przeniesienie"), ("198", "Nieusuwalne błędy sektorów")] {
        if let Some(v) = attr(p) {
            if v > 0 {
                warnings.push(format!("{label}: {v}."));
                verdict = worse(verdict, "bad");
            }
        }
    }
    if let Some(n) = &nvme {
        if let Some(v) = n.get("media_errors").and_then(|v| v.as_u64()) {
            if v > 0 {
                warnings.push(format!("NVMe: błędy nośnika: {v}."));
                verdict = worse(verdict, "bad");
            }
        }
        if let Some(v) = n.get("percentage_used").and_then(|v| v.as_u64()) {
            if v >= 90 {
                warnings.push(format!("NVMe: zużycie {v}% deklarowanej trwałości."));
                verdict = worse(verdict, "bad");
            } else if v >= 70 {
                warnings.push(format!("NVMe: zużycie {v}% deklarowanej trwałości."));
                verdict = worse(verdict, "warn");
            }
        }
        if n.get("critical_warning").and_then(|v| v.as_u64()).unwrap_or(0) > 0 {
            warnings.push("NVMe: aktywne ostrzeżenie krytyczne kontrolera.".into());
            verdict = worse(verdict, "bad");
        }
    }
    json!({
        "device": dev,
        "model": j.get("model_name"),
        "serial": j.get("serial_number"),
        "passed": passed,
        "tempC": j.pointer("/temperature/current"),
        "powerOnHours": j.pointer("/power_on_time/hours"),
        "powerCycles": j.get("power_cycle_count"),
        "attributes": attrs,
        "nvme": nvme.map(|n| json!({
            "percentageUsed": n.get("percentage_used"), "availableSpare": n.get("available_spare"),
            "mediaErrors": n.get("media_errors"), "unsafeShutdowns": n.get("unsafe_shutdowns"),
            "dataUnitsWritten": n.get("data_units_written")})),
        "warnings": warnings,
        "verdict": verdict,
    })
}

pub fn drives() -> Value {
    let disks = Disks::new_with_refreshed_list();
    let list: Vec<Value> = disks
        .list()
        .iter()
        .filter_map(|d| {
            let mount = d.mount_point().to_string_lossy();
            #[cfg(windows)]
            let id = disk_safety::volume_id(&mount)?;
            #[cfg(not(windows))]
            let id = String::new();
            Some(json!({
                "mount": mount,
                "volumeId": id,
                "maxTestMB": disk_safety::max_test_mb(d.available_space(), &d.file_system().to_string_lossy()),
                "name": d.name().to_string_lossy(),
                "fs": d.file_system().to_string_lossy(),
                "totalGB": (d.total_space() as f64 / 1_073_741_824.0 * 10.0).round() / 10.0,
                "freeGB": (d.available_space() as f64 / 1_073_741_824.0 * 10.0).round() / 10.0,
                "removable": d.is_removable(),
            }))
        })
        .collect();
    Value::Array(list)
}

pub fn disks() -> Result<Value, String> {
    // 1) Windows: Get-PhysicalDisk + niezawodność (Storage Reliability Counter)
    let script = r#"
$d=@(Get-PhysicalDisk | % { $c=$_ | Get-StorageReliabilityCounter
 [ordered]@{id="$($_.DeviceId)";name=$_.FriendlyName;media="$($_.MediaType)";bus="$($_.BusType)";health="$($_.HealthStatus)";op="$($_.OperationalStatus)";
 sizeGB=[math]::Round($_.Size/1GB,0);serial=("$($_.SerialNumber)").Trim();tempC=$c.Temperature;wear=$c.Wear;hours=$c.PowerOnHours;
 readErr=$c.ReadErrorsTotal;writeErr=$c.WriteErrorsTotal;startStop=$c.StartStopCycleCount} })
ConvertTo-Json -Depth 4 -Compress -InputObject $d
"#;
    let (phys, phys_err) = match ps_json(script) {
        Ok(v) => (as_vec(v), None),
        Err(e) => (vec![], Some(e)),
    };
    let mut out_disks = vec![];
    for mut d in phys {
        let mut warnings: Vec<String> = vec![];
        let mut verdict: &'static str = "ok";
        let health = d.get("health").and_then(|v| v.as_str()).unwrap_or("");
        if health.is_empty() || health.eq_ignore_ascii_case("Unknown") || health.eq_ignore_ascii_case("Unspecified") {
            warnings.push("Windows nie podał wiarygodnej oceny stanu dysku.".into());
            verdict = "unknown";
        } else if health != "Healthy" {
            warnings.push(format!("Windows ocenia stan dysku jako: {health}."));
            verdict = worse(verdict, "bad");
        }
        if let Some(w) = num(&d, "wear") {
            if w >= 90.0 {
                warnings.push(format!("Zużycie nośnika: {w:.0}%."));
                verdict = worse(verdict, "bad");
            } else if w >= 70.0 {
                warnings.push(format!("Zużycie nośnika: {w:.0}%."));
                verdict = worse(verdict, "warn");
            }
        }
        for (k, label) in [("readErr", "błędy odczytu"), ("writeErr", "błędy zapisu")] {
            if let Some(e) = num(&d, k) {
                if e > 0.0 {
                    warnings.push(format!("Zgłoszone {label}: {e:.0}."));
                    verdict = worse(verdict, "warn");
                }
            }
        }
        if let Some(t) = num(&d, "tempC") {
            if t >= 70.0 {
                warnings.push(format!("Wysoka temperatura: {t:.0} °C."));
                verdict = worse(verdict, "warn");
            }
        }
        if let Some(h) = num(&d, "hours") {
            if h >= 30000.0 {
                warnings.push(format!("Duży przebieg: {h:.0} godzin pracy (≈ {:.1} roku).", h / 8760.0));
                verdict = worse(verdict, "warn");
            }
        }
        d["warnings"] = json!(warnings);
        d["verdict"] = json!(verdict);
        out_disks.push(d);
    }

    // 2) smartctl (jeśli zainstalowany): pełne atrybuty SMART
    let mut smart = vec![];
    let smart_available;
    if let Some(bin) = find_smartctl() {
        smart_available = true;
        if let Some(scan) = smartctl_json(&bin, &["--scan", "-j"]) {
            if let Some(devs) = scan.get("devices").and_then(|v| v.as_array()) {
                for d in devs {
                    if let Some(name) = d.get("name").and_then(|v| v.as_str()) {
                        if let Some(s) = smart_summary(&bin, name) {
                            smart.push(s);
                        }
                    }
                }
            }
        }
    } else {
        smart_available = false;
    }

    let mut overall: &'static str = if out_disks.is_empty() && smart.is_empty() { "unknown" } else { "ok" };
    for d in out_disks.iter().chain(smart.iter()) {
        let v = d.get("verdict").and_then(|v| v.as_str()).unwrap_or("unknown");
        overall = worse(overall, match v { "bad" => "bad", "warn" => "warn", "ok" => "ok", _ => "unknown" });
    }
    Ok(json!({
        "disks": out_disks, "smart": smart, "smartctl": smart_available,
        "drives": drives(), "verdict": overall, "error": phys_err,
    }))
}

// ---------------------------------------------------------------- bateria

pub fn battery() -> Result<Value, String> {
    let script = r#"
$s=Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData | Select -First 1
$f=Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select -First 1
$c=Get-CimInstance -Namespace root\wmi -ClassName BatteryCycleCount | Select -First 1
$st=Get-CimInstance -Namespace root\wmi -ClassName BatteryStatus | Select -First 1
$g=Get-CimInstance Win32_Battery | Select -First 1
ConvertTo-Json -Depth 3 -Compress -InputObject ([ordered]@{
 present=[bool]$g; designMWh=$s.DesignedCapacity; fullMWh=$f.FullChargedCapacity; cycles=$c.CycleCount; maker=$s.ManufactureName;
 name=$s.DeviceName; remainingMWh=$st.RemainingCapacity; voltageMV=$st.Voltage; charging=$st.Charging; onAC=$st.PowerOnline;
 chargeRateMW=$st.ChargeRate; dischargeRateMW=$st.DischargeRate; percent=$g.EstimatedChargeRemaining })
"#;
    let mut b = ps_json(script)?;
    if b.is_null() || b.get("present").and_then(|v| v.as_bool()) != Some(true) {
        return Ok(json!({"present": false, "verdict": "unknown", "warnings": ["Nie wykryto baterii (komputer stacjonarny albo bateria niewidoczna dla systemu)."]}));
    }
    let mut warnings: Vec<String> = vec![];
    let mut verdict: &'static str = "ok";
    let design = num(&b, "designMWh").unwrap_or(0.0);
    let full = num(&b, "fullMWh").unwrap_or(0.0);
    if design > 0.0 && full > 0.0 {
        let health = (full / design * 100.0).min(100.0);
        b["healthPct"] = json!((health * 10.0).round() / 10.0);
        b["wearPct"] = json!(((100.0 - health) * 10.0).round() / 10.0);
        if health < 60.0 {
            warnings.push(format!("Bateria mocno zużyta: pełna pojemność to {health:.0}% fabrycznej."));
            verdict = "bad";
        } else if health < 80.0 {
            warnings.push(format!("Bateria zużyta: pełna pojemność to {health:.0}% fabrycznej."));
            verdict = "warn";
        }
    } else {
        warnings.push("System nie podaje pojemności projektowej lub aktualnej, więc nie da się policzyć zużycia.".into());
        verdict = "unknown";
    }
    match num(&b, "cycles") {
        Some(c) if c > 0.0 => {
            if c >= 1000.0 {
                warnings.push(format!("Bardzo dużo cykli ładowania: {c:.0}."));
                verdict = worse(verdict, "bad");
            } else if c >= 600.0 {
                warnings.push(format!("Sporo cykli ładowania: {c:.0}."));
                verdict = worse(verdict, "warn");
            }
        }
        _ => warnings.push("Licznik cykli niedostępny (wiele laptopów go nie udostępnia).".into()),
    }
    b["warnings"] = json!(warnings);
    b["verdict"] = json!(verdict);
    Ok(b)
}

// ---------------------------------------------------------------- porty USB i monitory

fn output_name(code: i64) -> &'static str {
    match code {
        -2147483648 | 2147483648 => "wbudowany ekran (laptop)",
        0 => "VGA (D-Sub)",
        1 => "S-Video",
        2 => "composite",
        3 => "component",
        4 => "DVI",
        5 => "HDMI",
        6 => "LVDS (wbudowany)",
        8 => "D-JPN",
        9 => "SDI",
        10 => "DisplayPort (zewnętrzny)",
        11 => "DisplayPort (wbudowany)",
        12 => "UDI",
        13 => "UDI (wbudowany)",
        14 => "SDTV",
        15 => "Miracast (bezprzewodowo)",
        _ => "nieznane",
    }
}

pub fn ports_displays() -> Result<Value, String> {
    let script = r#"
function Dec($a){ -join ($a | ? {$_ -ne 0} | % {[char]$_}) }
$usb=@(Get-PnpDevice -PresentOnly | ? { $_.InstanceId -like 'USB\*' -or $_.Class -eq 'USB' } | % { [ordered]@{name=$_.FriendlyName;cls="$($_.Class)";status="$($_.Status)";id=$_.InstanceId} })
$ids=@(Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorID)
$cp=@(Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorConnectionParams)
$mon=@($ids | % { $i=$_.InstanceName; $c=$cp | ? { $_.InstanceName -eq $i } | Select -First 1
 [ordered]@{maker=(Dec $_.ManufacturerName);model=(Dec $_.UserFriendlyName);serial=(Dec $_.SerialNumberID);year=$_.YearOfManufacture;week=$_.WeekOfManufacture;output=[int64]$c.VideoOutputTechnology} })
ConvertTo-Json -Depth 4 -Compress -InputObject ([ordered]@{usb=$usb;monitors=$mon})
"#;
    let v = ps_json(script)?;
    let usb = as_vec(v.get("usb").cloned().unwrap_or(Value::Null));
    let monitors: Vec<Value> = as_vec(v.get("monitors").cloned().unwrap_or(Value::Null))
        .into_iter()
        .map(|mut m| {
            let code = m.get("output").and_then(|x| x.as_i64()).unwrap_or(-1);
            m["outputName"] = json!(output_name(code));
            m
        })
        .collect();
    Ok(json!({ "usb": usb, "monitors": monitors }))
}

// ---------------------------------------------------------------- test RAM

/// Test wzorców w przydzielonym bloku pamięci. System pilnuje reszty RAM-u,
/// więc to nie zastępuje MemTest86, ale wykrywa wyraźnie wadliwe moduły.
pub fn ram_test(mb: u64) -> Result<Value, String> {
    let mut sys = System::new();
    sys.refresh_memory();
    let avail_mb = sys.available_memory() / 1_048_576;
    if avail_mb < 24 { return Err("Za mało wolnej pamięci do testu.".into()); }
    let mb = mb.clamp(16, (avail_mb * 7 / 10).min(4096));
    let words = (mb * 1_048_576 / 8) as usize;
    let mut v: Vec<u64> = Vec::new();
    v.try_reserve_exact(words).map_err(|_| "Nie udało się przydzielić tyle pamięci. Zamknij inne programy albo wybierz mniej.".to_string())?;
    v.resize(words, 0);

    let t0 = Instant::now();
    let mut errors: u64 = 0;
    let mut first: Vec<u64> = vec![];
    let mut checked = 0u64;
    let patterns: [u64; 9] = [0, u64::MAX, 0xAAAA_AAAA_AAAA_AAAA, 0x5555_5555_5555_5555, 0x0F0F_0F0F_0F0F_0F0F, 0xF0F0_F0F0_F0F0_F0F0, 1 << 0, 1 << 31, 1 << 63];
    let p = v.as_mut_ptr();
    for pat in patterns {
        unsafe {
            for i in 0..words {
                p.add(i).write_volatile(pat);
            }
            for i in 0..words {
                if p.add(i).read_volatile() != pat {
                    errors += 1;
                    if first.len() < 8 {
                        first.push(i as u64 * 8);
                    }
                }
            }
        }
        checked += words as u64 * 8;
    }
    // adres jako dane: wykrywa błędy adresowania i duplikaty linii
    let magic = 0x9E37_79B9_7F4A_7C15u64;
    unsafe {
        for i in 0..words {
            p.add(i).write_volatile((i as u64).wrapping_mul(magic) ^ i as u64);
        }
        for i in 0..words {
            if p.add(i).read_volatile() != (i as u64).wrapping_mul(magic) ^ i as u64 {
                errors += 1;
                if first.len() < 8 {
                    first.push(i as u64 * 8);
                }
            }
        }
    }
    checked += words as u64 * 8;
    drop(v);
    Ok(json!({
        "testedMB": mb, "patterns": patterns.len() + 1, "checkedMB": checked / 1_048_576,
        "errors": errors, "firstErrorOffsets": first, "seconds": (t0.elapsed().as_secs_f64() * 10.0).round() / 10.0,
        "verdict": if errors == 0 { "ok" } else { "bad" },
    }))
}

// ---------------------------------------------------------------- CPU pod obciążeniem

#[derive(Serialize, Clone, Debug)]
pub struct Tick {
    pub t: u32,
    pub mops: f64,
    pub freq_mhz: Option<u64>,
    pub usage: f32,
    pub temp_c: Option<f32>,
}

fn cpu_temp() -> Option<f32> {
    let comps = Components::new_with_refreshed_list();
    let mut best: Option<f32> = None;
    for c in comps.list() {
        let l = c.label().to_lowercase();
        if l.contains("cpu") || l.contains("core") || l.contains("package") || l.contains("tctl") || l.contains("tz") || l.contains("thermal") {
            if let Some(t) = c.temperature() {
                if t.is_finite() && t > 0.0 && t < 130.0 {
                    best = Some(best.map_or(t, |b: f32| b.max(t)));
                }
            }
        }
    }
    best
}

/// Ustawienie na true przerywa trwający test CPU (sprawdzane co sekundę).
pub static CPU_CANCEL: AtomicBool = AtomicBool::new(false);
static CPU_RUNNING: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn cpu_stress<F: FnMut(&Tick)>(secs: u32, threads: usize, mut on_tick: F) -> Result<Value, String> {
    let _running = CPU_RUNNING.try_lock().map_err(|_| "Test CPU już trwa.".to_string())?;
    CPU_CANCEL.store(false, Ordering::Relaxed);
    let available = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1);
    let n = threads.clamp(1, available.min(256));
    let secs = secs.clamp(5, 600);
    let stop = Arc::new(AtomicBool::new(false));
    let counter = Arc::new(AtomicU64::new(0));
    let mut handles = vec![];
    for _ in 0..n {
        let (worker_stop, counter) = (stop.clone(), counter.clone());
        let worker = std::thread::Builder::new().spawn(move || {
            let mut x: f64 = 1.0001;
            while !worker_stop.load(Ordering::Relaxed) {
                for _ in 0..20_000 {
                    x = x.sin() * x.cos() + (x * x + 1.000_000_1).sqrt();
                }
                std::hint::black_box(x);
                counter.fetch_add(20_000, Ordering::Relaxed);
            }
        });
        match worker {
            Ok(handle) => handles.push(handle),
            Err(e) => {
                stop.store(true, Ordering::Relaxed);
                for h in handles { let _ = h.join(); }
                return Err(format!("Nie można uruchomić wątków CPU: {e}"));
            }
        }
    }
    let mut sys = System::new();
    sys.refresh_cpu_all();
    let mut ticks: Vec<Tick> = vec![];
    let mut thermal_stop = false;
    let mut cancelled = false;
    for t in 1..=secs {
        std::thread::sleep(Duration::from_secs(1));
        let ops = counter.swap(0, Ordering::Relaxed);
        sys.refresh_cpu_all();
        let freqs: Vec<u64> = sys.cpus().iter().map(|c| c.frequency()).filter(|f| *f > 0).collect();
        let freq = if freqs.is_empty() { None } else { Some(freqs.iter().sum::<u64>() / freqs.len() as u64) };
        let tick = Tick { t, mops: ops as f64 / 1e6, freq_mhz: freq, usage: sys.global_cpu_usage(), temp_c: cpu_temp() };
        on_tick(&tick);
        thermal_stop = tick.temp_c.is_some_and(|t| t >= 95.0);
        ticks.push(tick);
        cancelled = CPU_CANCEL.load(Ordering::Relaxed);
        if thermal_stop || cancelled { break; }
    }
    stop.store(true, Ordering::Relaxed);
    for h in handles {
        let _ = h.join();
    }

    let avg = |it: Vec<f64>| if it.is_empty() { 0.0 } else { it.iter().sum::<f64>() / it.len() as f64 };
    let k = ((ticks.len() / 4).max(1)).min(5);
    let first = avg(ticks.iter().skip(1).take(k).map(|t| t.mops).collect());
    let last = avg(ticks.iter().rev().take(k).map(|t| t.mops).collect());
    let drop = if first > 0.0 { (first - last) / first * 100.0 } else { 0.0 };
    let f_first = avg(ticks.iter().skip(1).take(k).filter_map(|t| t.freq_mhz.map(|f| f as f64)).collect());
    let f_last = avg(ticks.iter().rev().take(k).filter_map(|t| t.freq_mhz.map(|f| f as f64)).collect());
    let max_temp = ticks.iter().filter_map(|t| t.temp_c).fold(None, |m: Option<f32>, t| Some(m.map_or(t, |x| x.max(t))));
    let mean = avg(ticks.iter().skip(1).map(|t| t.mops).collect());
    let mut warnings: Vec<String> = vec![];
    let mut verdict = "ok";
    if drop > 15.0 {
        warnings.push(format!("Wydajność spadła o {drop:.0}% w trakcie testu: procesor zwalnia (throttling), przegrzewa się lub ma za słabe zasilanie."));
        verdict = if drop > 35.0 { "bad" } else { "warn" };
    }
    if f_first > 0.0 && (f_first - f_last) / f_first * 100.0 > 20.0 {
        warnings.push(format!("Taktowanie spadło z ok. {f_first:.0} do {f_last:.0} MHz."));
        verdict = worse(verdict, "warn");
    }
    if let Some(t) = max_temp {
        if t >= 95.0 {
            warnings.push(format!("Temperatura sięgnęła {t:.0} °C."));
            verdict = worse(verdict, "bad");
        } else if t >= 85.0 {
            warnings.push(format!("Wysoka temperatura: {t:.0} °C."));
            verdict = worse(verdict, "warn");
        }
    }
    if thermal_stop { warnings.push("Test przerwany automatycznie po osiągnięciu 95°C.".into()); verdict = "bad"; }
    else if cancelled { warnings.push("Test przerwany przez użytkownika; wynik niepełny.".into()); verdict = worse(verdict, "unknown"); }
    if max_temp.is_none() {
        warnings.push("Brak czujnika temperatury CPU – nie można potwierdzić bezpieczeństwa termicznego.".into());
        verdict = worse(verdict, "unknown");
    }
    Ok(json!({
        "threads": n, "seconds": ticks.len(), "requestedSeconds": secs, "cancelled": cancelled, "thermalStop": thermal_stop, "meanMops": (mean * 10.0).round() / 10.0, "dropPct": (drop * 10.0).round() / 10.0,
        "freqStartMHz": f_first.round(), "freqEndMHz": f_last.round(), "maxTempC": max_temp,
        "tempAvailable": max_temp.is_some(), "warnings": warnings, "verdict": verdict,
    }))
}

// ---------------------------------------------------------------- dysk / pendrive: zapis, odczyt, weryfikacja

fn fill_block(buf: &mut [u8], block: u64) {
    // xorshift64*, ziarno zależne od numeru bloku, dzięki temu odczyt da się zweryfikować bez trzymania danych
    let mut s = block.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    for chunk in buf.chunks_exact_mut(8) {
        s ^= s >> 12;
        s ^= s << 25;
        s ^= s >> 27;
        chunk.copy_from_slice(&s.wrapping_mul(0x2545_F491_4F6C_DD1D).to_le_bytes());
    }
}

static DISK_RUNNING: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(windows)]
pub fn disk_speed(dir: &str, volume_id: &str, size_mb: u64, confirmed: bool) -> Result<Value, String> {
    if !confirmed { return Err("Potwierdź zapis danych na wybranym nośniku.".into()); }
    let _running = DISK_RUNNING.try_lock().map_err(|_| "Test dysku już trwa.".to_string())?;
    let (path, limit) = disk_safety::resolve_target(dir, volume_id)?;
    disk_safety::validate_size(size_mb, limit)?;
    disk_speed_at(&path, size_mb)
}

#[cfg(not(windows))]
pub fn disk_speed(_dir: &str, _volume_id: &str, _size_mb: u64, _confirmed: bool) -> Result<Value, String> {
    Err("Ten test w aplikacji desktop jest dostępny na Windows.".into())
}

fn disk_speed_at(dir: &Path, size_mb: u64) -> Result<Value, String> {
    const BLOCK: usize = 8 * 1024 * 1024;
    disk_safety::validate_size(size_mb, 16384)?;
    let blocks = size_mb * 1_048_576 / BLOCK as u64;
    let mut f: File = disk_safety::new_test_file(dir).map_err(|e| format!("Nie można utworzyć nowego pliku testowego: {e}"))?;
    let result = (|| -> Result<Value, String> {
        let mut buf = vec![0u8; BLOCK];
        let t0 = Instant::now();
        {
            for b in 0..blocks {
                fill_block(&mut buf, b);
                f.write_all(&buf).map_err(|e| format!("Błąd zapisu (brak miejsca lub uszkodzony nośnik): {e}"))?;
            }
            f.flush().map_err(|e| e.to_string())?;
            f.sync_all().map_err(|e| format!("Błąd synchronizacji zapisu: {e}"))?;
        }
        let write_s = t0.elapsed().as_secs_f64();
        let t1 = Instant::now();
        f.seek(SeekFrom::Start(0)).map_err(|e| format!("Nie można rozpocząć odczytu: {e}"))?;
        let mut expect = vec![0u8; BLOCK];
        let mut bad_blocks = 0u64;
        for b in 0..blocks {
            f.read_exact(&mut buf).map_err(|e| format!("Błąd odczytu: {e}"))?;
            fill_block(&mut expect, b);
            if buf != expect {
                bad_blocks += 1;
            }
        }
        let read_s = t1.elapsed().as_secs_f64();
        let mb = (blocks * BLOCK as u64) as f64 / 1_048_576.0;
        let w = mb / write_s.max(0.001);
        let r = mb / read_s.max(0.001);
        let mut warnings: Vec<String> = vec![];
        let mut verdict = "ok";
        if bad_blocks > 0 {
            warnings.push(format!("Dane odczytane inaczej niż zapisane w {bad_blocks} z {blocks} bloków. Możliwa awaria lub fałszywa pojemność (wynik nie rozstrzyga przyczyny)."));
            verdict = "bad";
        }
        if w < 15.0 {
            warnings.push(format!("Bardzo wolny zapis ({w:.0} MB/s)."));
            verdict = worse(verdict, "warn");
        }
        Ok(json!({
            "testedMB": mb.round(), "writeMBs": w.round(), "readMBs": r.round(), "badBlocks": bad_blocks,
            "note": "Odczyt może pochodzić z pamięci podręcznej systemu. Test pliku sprawdza tylko zapisany obszar; nie potwierdza pełnej pojemności nośnika.",
            "warnings": warnings, "verdict": verdict,
        }))
    })();
    drop(f);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ram_small() {
        let r = ram_test(32).unwrap();
        assert_eq!(r["errors"], 0);
        assert_eq!(r["verdict"], "ok");
    }

    #[test]
    fn disk_roundtrip_preserves_user_files() {
        let dir = std::env::temp_dir().join(format!("hardcheck-fixture-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let old = dir.join("hardcheck_speedtest.bin");
        std::fs::write(&old, b"important file").unwrap();
        let r = disk_speed_at(&dir, 64).unwrap();
        assert_eq!(r["badBlocks"], 0);
        assert!(r["writeMBs"].as_f64().unwrap() > 0.0);
        assert_eq!(std::fs::read(&old).unwrap(), b"important file");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        std::fs::remove_file(old).unwrap();
        std::fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn disk_bad_dir() {
        assert!(disk_speed_at(Path::new("/nie/ma/takiego/folderu"), 64).is_err());
    }

    #[test]
    fn smart_unknown_when_missing_or_failed() {
        assert_eq!(smart_summary_json(&json!({}), "test")["verdict"], "unknown");
        assert_eq!(smart_summary_json(&json!({"smart_status":{"passed":true},"smartctl":{"exit_status":2}}), "test")["verdict"], "unknown");
        assert_eq!(smart_summary_json(&json!({"smart_status":{"passed":false}}), "test")["verdict"], "bad");
        assert_eq!(smart_summary_json(&json!({"smart_status":{"passed":true}}), "test")["verdict"], "ok");
    }

    #[cfg(windows)]
    #[test]
    fn reject_changed_volume_and_arbitrary_directory() {
        let drive = std::env::var("SystemDrive").unwrap_or("C:".into()) + "\\";
        assert!(disk_safety::volume_id(&drive).is_some());
        assert!(disk_speed(&drive, "wrong", 64, true).is_err());
        assert!(disk_speed(&(drive.clone() + "Windows"), "wrong", 64, true).is_err());
        assert!(disk_speed(&drive, "", 64, false).is_err());
    }

    static CPU_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[test]
    fn cpu_short() {
        let _g = CPU_LOCK.lock().unwrap();
        let mut n = 0;
        let r = cpu_stress(5, 2, |_| n += 1).unwrap();
        assert!((1..=5).contains(&n));
        assert_eq!(r["seconds"], n);
    }

    #[test]
    fn cpu_cancel() {
        let _g = CPU_LOCK.lock().unwrap();
        let t0 = Instant::now();
        let h = std::thread::spawn(|| cpu_stress(30, 1, |_| {}));
        std::thread::sleep(Duration::from_millis(2500));
        CPU_CANCEL.store(true, Ordering::Relaxed);
        h.join().unwrap().unwrap();
        assert!(t0.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn sysinfo_works() {
        let r = system_info().unwrap();
        assert!(r["coresLogical"].as_u64().unwrap() >= 1);
    }

    #[test]
    fn windows_only_errors_cleanly() {
        if !cfg!(windows) {
            assert!(battery().is_err());
            assert!(ports_displays().is_err());
        }
    }

    #[test]
    fn drives_list() {
        assert!(drives().is_array());
    }

    #[test]
    fn output_codes() {
        assert_eq!(output_name(5), "HDMI");
        assert_eq!(output_name(2147483648), "wbudowany ekran (laptop)");
    }
}
