//! „Czarna skrzynka”: co kilka sekund dopisuje do pliku temperatury, taktowanie i obciążenie.
//! Każdy wiersz trafia od razu na dysk, więc po zawieszeniu komputera widać ostatnie chwile przed awarią.
use crate::gpu::gpus;
use serde_json::{json, Value};
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use sysinfo::System;

const KEEP: usize = 20;
const MAX_BYTES: u64 = 60 * 1024 * 1024;
static RUNNING: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);
static CURRENT: Mutex<Option<PathBuf>> = Mutex::new(None);

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// Odczyty, których nie ma w sysinfo. Jeden proces na całą sesję; kończy się sam, gdy program zniknie.
// Napięcia i temperatury rdzeni Windows udostępnia tylko przez sterownik, dlatego bierzemy je z LibreHardwareMonitor, jeśli działa.
#[cfg(windows)]
const HELPER: &str = r#"
[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; $n=0; $disks=@(); $ns=$null
foreach($x in 'root/LibreHardwareMonitor','root/OpenHardwareMonitor'){ if(Get-CimInstance -Namespace $x -ClassName Sensor | Select-Object -First 1){ $ns=$x; break } }
while($true){
 $z=@(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation)
 $p=Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
 $g=$null; if($n % 2 -eq 0){ $s=@(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "Name LIKE '%engtype_3D' AND UtilizationPercentage > 0"); $g=[math]::Min(100,[int](($s | Measure-Object UtilizationPercentage -Sum).Sum)); $gl=$g }
 if($n % 15 -eq 0){ $disks=@(Get-PhysicalDisk | ForEach-Object { $c=$_ | Get-StorageReliabilityCounter; if($c.Temperature -gt 0){ [ordered]@{n=[string]$_.FriendlyName;t=[int]$c.Temperature} } }) }
 $h=@(); if($ns){ $h=@(Get-CimInstance -Namespace $ns -ClassName Sensor | Where-Object { $_.SensorType -in 'Temperature','Voltage' -and $_.Value -gt 0 } | Select-Object -First 80 | ForEach-Object { [ordered]@{n=[string]$_.Name;k=[string]$_.SensorType;p=[string]$_.Parent;v=[math]::Round($_.Value,2)} }) }
 $b=Get-CimInstance -Namespace root/wmi -ClassName BatteryStatus | Select-Object -First 1
 $o=[ordered]@{ zone=@($z | Where-Object { $_.HighPrecisionTemperature -gt 2800 } | ForEach-Object { [math]::Round($_.HighPrecisionTemperature/10-273.15,1) }); limit=($z | Measure-Object ThrottleReasons -Maximum).Maximum; mhz=$(if($p){[int]($p.ProcessorFrequency*$p.PercentProcessorPerformance/100)}); gpu=$gl; disks=$disks; hw=$h; ac=$(if($b){[bool]$b.PowerOnline}); bv=$(if($b.Voltage){[int]$b.Voltage}) }
 [Console]::Out.WriteLine((ConvertTo-Json -Depth 4 -Compress -InputObject $o)); [Console]::Out.Flush(); if($?){}else{exit}
 $n++; Start-Sleep -Seconds __STEP__
}"#;

type Shared = Arc<Mutex<(Value, Option<Instant>)>>;
#[cfg(windows)]
fn helper(step: u64, shared: Shared) -> Option<std::process::Child> {
    let mut c = std::process::Command::new("powershell");
    c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", &HELPER.replace("__STEP__", &step.to_string())]);
    c.stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).stdin(std::process::Stdio::null());
    let mut child = crate::no_window(&mut c).spawn().ok()?;
    let out = child.stdout.take()?;
    std::thread::spawn(move || {
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            if let Ok(v) = serde_json::from_str::<Value>(&line) {
                if let Ok(mut s) = shared.lock() { *s = (v, Some(Instant::now())); }
            }
        }
    });
    Some(child)
}
#[cfg(not(windows))]
fn helper(_step: u64, _shared: Shared) -> Option<std::process::Child> { None }

fn list(v: &Value, key: &str) -> Vec<Value> { v.get(key).and_then(|x| x.as_array()).cloned().unwrap_or_default() }

/// Temperatura procesora i napięcia: najpierw LibreHardwareMonitor, potem strefa termiczna płyty.
fn digest(x: &Value) -> (Option<f64>, bool, Vec<Value>) {
    let (mut core, mut volts) = (None::<f64>, vec![]);
    for s in list(x, "hw") {
        let (name, kind, parent) = (s["n"].as_str().unwrap_or("").to_lowercase(), s["k"].as_str().unwrap_or(""), s["p"].as_str().unwrap_or("").to_lowercase());
        let Some(v) = s["v"].as_f64() else { continue };
        if kind == "Temperature" && parent.contains("cpu") && v < 130.0 && !name.contains("distance") {
            core = Some(core.map_or(v, |c: f64| c.max(v)));
        }
        if kind == "Voltage" && ["12v", "+5v", "3.3v", "3vcc", "vcore", "avcc", "cpu core"].iter().any(|k| name.contains(k)) && volts.len() < 8 {
            volts.push(json!({ "n": s["n"], "v": v }));
        }
    }
    if core.is_some() {
        return (core, true, volts);
    }
    (list(x, "zone").iter().filter_map(|z| z.as_f64()).filter(|t| *t > 5.0 && *t < 130.0).reduce(f64::max), false, volts)
}

fn prune(dir: &Path) {
    let mut files = files(dir);
    while files.len() >= KEEP {
        let _ = std::fs::remove_file(files.remove(0));
    }
}
fn files(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir).map(|r| r.flatten().map(|e| e.path()).filter(|p| is_log(p)).collect()).unwrap_or_default();
    v.sort();
    v
}
fn is_log(p: &Path) -> bool {
    p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.strip_prefix("zapis-").and_then(|n| n.strip_suffix(".jsonl")).is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit())))
}

/// Działa do monitor_stop(). on_tick dostaje każdy pomiar.
pub fn monitor_run<F: FnMut(&Value)>(dir: &Path, step: u64, limit: Option<u64>, mut on_tick: F) -> Result<Value, String> {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err("Zapis już działa.".into());
    }
    struct Done;
    impl Drop for Done {
        fn drop(&mut self) {
            if let Ok(mut c) = CURRENT.lock() { *c = None; }
            RUNNING.store(false, Ordering::SeqCst);
        }
    }
    let _done = Done;
    STOP.store(false, Ordering::SeqCst);
    let step = step.clamp(1, 30);
    std::fs::create_dir_all(dir).map_err(|e| format!("Nie można utworzyć folderu zapisu: {e}"))?;
    prune(dir);
    let start = now();
    let path = dir.join(format!("zapis-{start}.jsonl"));
    let mut file = OpenOptions::new().create_new(true).append(true).open(&path).map_err(|e| format!("Nie można utworzyć pliku zapisu: {e}"))?;
    if let Ok(mut c) = CURRENT.lock() { *c = Some(path.clone()); }
    let mut put = |v: &Value| -> Result<u64, String> {
        writeln!(file, "{v}").and_then(|_| file.sync_data()).map_err(|e| format!("Nie można zapisać pomiaru: {e}"))?;
        Ok(file.metadata().map(|m| m.len()).unwrap_or(0))
    };
    put(&json!({ "start": start, "step": step, "v": 1 }))?;
    let shared: Shared = Arc::new(Mutex::new((Value::Null, None)));
    let mut child = helper(step, shared.clone());
    let mut sys = System::new();
    let (mut count, mut error) = (0u64, None);
    while !STOP.load(Ordering::SeqCst) {
        let due = Instant::now() + Duration::from_secs(step);
        while Instant::now() < due && !STOP.load(Ordering::SeqCst) { std::thread::sleep(Duration::from_millis(100)); }
        if STOP.load(Ordering::SeqCst) { break; }
        sys.refresh_cpu_all();
        sys.refresh_memory();
        let extra = shared.lock().ok().filter(|s| s.1.is_some_and(|t| t.elapsed() < Duration::from_secs(step * 4 + 20))).map(|s| s.0.clone()).unwrap_or(Value::Null);
        let (cpu_t, exact, volts) = digest(&extra);
        let freqs: Vec<u64> = sys.cpus().iter().map(|c| c.frequency()).filter(|f| *f > 0).collect();
        let mhz = extra["mhz"].as_u64().or((!freqs.is_empty()).then(|| freqs.iter().sum::<u64>() / freqs.len() as u64));
        let round = |x: f64| (x * 10.0).round() / 10.0;
        let sample = json!({ "t": now(), "cpu": round(sys.global_cpu_usage() as f64), "mhz": mhz, "cpuT": cpu_t.map(round), "exact": exact, "ram": round(sys.used_memory() as f64 / sys.total_memory().max(1) as f64 * 100.0),
            "gpus": gpus(), "gpuLoad": extra["gpu"], "disks": extra["disks"], "volts": volts, "ac": extra["ac"], "bv": extra["bv"], "limit": extra["limit"] });
        match put(&sample) {
            Ok(n) if n > MAX_BYTES => { error = Some("Plik zapisu osiągnął limit wielkości.".to_string()); }
            Err(e) => error = Some(e),
            _ => {}
        }
        count += 1;
        on_tick(&sample);
        if error.is_some() || limit.is_some_and(|l| count >= l) { break; }
    }
    let _ = put(&json!({ "end": now() }));
    if let Some(c) = child.as_mut() { let _ = c.kill(); let _ = c.wait(); }
    Ok(json!({ "file": name(&path), "count": count, "error": error }))
}
pub fn monitor_stop() { STOP.store(true, Ordering::SeqCst); }
/// Zatrzymuje zapis i chwilę czeka, żeby zdążył zamknąć plik (przy zamykaniu programu).
pub fn monitor_finish() {
    monitor_stop();
    for _ in 0..30 { if !RUNNING.load(Ordering::SeqCst) { break; } std::thread::sleep(Duration::from_millis(100)); }
}
fn name(p: &Path) -> String { p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default() }

/// Lista sesji, od najnowszej. „crashed”: brak zamknięcia, a komputer uruchomił się już po ostatnim pomiarze.
pub fn monitor_sessions(dir: &Path) -> Value {
    let (boot, current) = (System::boot_time(), CURRENT.lock().ok().and_then(|c| c.clone()));
    let mut out = vec![];
    for p in files(dir).into_iter().rev() {
        let Some((start, last, ended)) = ends(&p) else { continue };
        let live = current.as_ref() == Some(&p);
        out.push(json!({ "file": name(&p), "start": start, "last": last, "ended": ended, "live": live, "crashed": !ended && !live && last < boot }));
    }
    json!({ "running": RUNNING.load(Ordering::SeqCst), "sessions": out, "boot": boot })
}
fn ends(p: &Path) -> Option<(u64, u64, bool)> {
    let mut f = File::open(p).ok()?;
    let mut first = String::new();
    BufReader::new(&f).read_line(&mut first).ok()?;
    let start = serde_json::from_str::<Value>(&first).ok()?["start"].as_u64()?;
    let len = f.metadata().ok()?.len();
    f.seek(SeekFrom::Start(len.saturating_sub(16 * 1024))).ok()?;
    let mut tail = vec![];
    f.read_to_end(&mut tail).ok()?;
    let (mut last, mut ended) = (start, false);
    for l in String::from_utf8_lossy(&tail).lines() {
        // ostatni wiersz po zaniku zasilania bywa ucięty albo wypełniony zerami
        let Ok(v) = serde_json::from_str::<Value>(l) else { continue };
        if let Some(t) = v["t"].as_u64() { last = t; }
        if let Some(t) = v["end"].as_u64() { last = last.max(t); ended = true; }
    }
    Some((start, last, ended))
}
/// Pomiary z jednej sesji: ostatnie „seconds” sekund, najwyżej 1500 punktów.
pub fn monitor_read(dir: &Path, file: &str, seconds: u64) -> Result<Value, String> {
    let p = dir.join(file);
    if !is_log(Path::new(file)) || p.parent() != Some(dir) {
        return Err("Nieprawidłowa nazwa zapisu.".into());
    }
    let (start, last, ended) = ends(&p).ok_or("Nie można odczytać zapisu.")?;
    let from = last.saturating_sub(seconds.max(10));
    let f = File::open(&p).map_err(|e| e.to_string())?;
    let mut rows: Vec<Value> = BufReader::new(f).split(b'\n').map_while(Result::ok).filter_map(|l| serde_json::from_slice::<Value>(&l).ok()).filter(|v| v["t"].as_u64().is_some_and(|t| t >= from)).collect();
    if rows.len() > 1500 {
        let k = rows.len().div_ceil(1500);
        let n = rows.len();
        rows = rows.into_iter().enumerate().filter(|(i, _)| i % k == 0 || *i + 30 > n).map(|x| x.1).collect();
    }
    Ok(json!({ "file": file, "start": start, "last": last, "ended": ended, "rows": rows }))
}
pub fn monitor_delete(dir: &Path) -> Result<Value, String> {
    let current = CURRENT.lock().ok().and_then(|c| c.clone());
    for p in files(dir) { if current.as_ref() != Some(&p) { std::fs::remove_file(&p).map_err(|e| e.to_string())?; } }
    Ok(monitor_sessions(dir))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tmp(n: &str) -> PathBuf { let d = std::env::temp_dir().join(format!("paker-mon-{n}-{}", std::process::id())); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap(); d }
    #[test]
    fn sensors_prefer_exact_core_temperature() {
        let x = json!({ "zone": [27.9, 41.0], "hw": [{ "n": "CPU Package", "k": "Temperature", "p": "/intelcpu/0", "v": 71.0 }, { "n": "Core Distance to TjMax", "k": "Temperature", "p": "/intelcpu/0", "v": 99.0 }, { "n": "GPU Core", "k": "Temperature", "p": "/gpu/0", "v": 90.0 }, { "n": "+12V", "k": "Voltage", "p": "/lpc/0", "v": 12.1 }] });
        let (t, exact, v) = digest(&x);
        assert_eq!((t, exact, v.len()), (Some(71.0), true, 1));
        assert_eq!(digest(&json!({ "zone": [27.9, 41.0] })), (Some(41.0), false, vec![]));
        assert_eq!(digest(&Value::Null), (None, false, vec![]));
    }
    #[test]
    fn crash_is_recognised_and_cut_line_ignored() {
        let d = tmp("awaria");
        std::fs::write(d.join("zapis-1000.jsonl"), "{\"start\":1000,\"step\":2}\n{\"t\":1002,\"cpu\":5}\n{\"t\":1004,\"cpu\":99}\n{\"t\":10\0\0\0").unwrap();
        std::fs::write(d.join("zapis-2000.jsonl"), "{\"start\":2000}\n{\"t\":2002}\n{\"end\":2003}\n").unwrap();
        std::fs::write(d.join("inny.jsonl"), "x").unwrap();
        let s = monitor_sessions(&d);
        let l = s["sessions"].as_array().unwrap();
        assert_eq!(l.len(), 2);
        assert_eq!((l[0]["ended"].as_bool(), l[0]["crashed"].as_bool()), (Some(true), Some(false)));
        assert_eq!((l[1]["last"].as_u64(), l[1]["crashed"].as_bool()), (Some(1004), Some(true)));
        let r = monitor_read(&d, "zapis-1000.jsonl", 300).unwrap();
        assert_eq!(r["rows"].as_array().unwrap().len(), 2);
        for bad in ["../x", "inny.jsonl", "zapis-.jsonl", "zapis-1/../zapis-1000.jsonl"] { assert!(monitor_read(&d, bad, 9).is_err()); }
        std::fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn records_and_closes() {
        let d = tmp("zapis");
        for i in 0..25 { std::fs::write(d.join(format!("zapis-10000000{i:02}.jsonl")), "{\"start\":1}\n").unwrap(); }
        let mut seen = 0;
        let r = monitor_run(&d, 1, Some(if cfg!(windows) { 14 } else { 2 }), |v| { seen += 1; println!("{v}"); }).unwrap();
        assert!(seen >= 2 && r["error"].is_null());
        assert!(files(&d).len() <= KEEP);
        let s = monitor_sessions(&d);
        assert_eq!(s["sessions"][0]["ended"], true);
        let rows = monitor_read(&d, r["file"].as_str().unwrap(), 600).unwrap()["rows"].as_array().unwrap().clone();
        assert_eq!(rows.len(), seen);
        if cfg!(windows) { assert!(rows.last().unwrap()["mhz"].as_u64().unwrap() > 100, "{:?}", rows.last()); }
        std::fs::remove_dir_all(&d).unwrap();
    }
}
