//! Dziennik zdarzeń Windows, niebieskie ekrany i pliki minidump. Tylko odczyt.
use crate::ps_json;
use serde_json::{json, Value};
use std::io::Read;
use std::path::Path;

const SCRIPT: &str = r#"
$since=(Get-Date).AddDays(-__DAYS__)
function U($t){ if($t){[DateTimeOffset]::new($t).ToUnixTimeSeconds()} }
function P($e,$i){ if($e.Properties.Count -gt $i){ $v=$e.Properties[$i].Value; if($v -is [byte[]]){''}else{ $s=[string]$v; if($s.Length -gt 200){$s.Substring(0,200)}else{$s} } }else{''} }
function Msg($e){ $m=[string]$e.Message; $m=($m -replace '\s+',' ').Trim(); if($m.Length -gt 400){$m.Substring(0,400)+'...'}else{$m} }
function EvGroup($list){ @($list | Group-Object { $_.ProviderName+'|'+$_.Id } | Sort-Object Count -Descending | Select-Object -First 60 | ForEach-Object { $n=$_.Group | Sort-Object TimeCreated -Descending; $f=$n | Select-Object -First 1; [ordered]@{ p=$f.ProviderName; i=$f.Id; n=$_.Count; last=(U $f.TimeCreated); times=@($n | Select-Object -First 200 | ForEach-Object { U $_.TimeCreated }); d=@((P $f 0),(P $f 1),(P $f 2)); m=(Msg $f) } }) }
$admin=([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$allow='^(Microsoft-Windows-WHEA-Logger\|(1|17|18|19|20|46|47)|(disk|Disk)\|(7|11|15|51|52|153|154|157)|(storahci|stornvme|iaStor.*|nvme.*|iaNVMe.*|amd_sata|amdsata|RST.*|vsmraid|secnvme.*)\|(11|129)|(Ntfs|Microsoft-Windows-Ntfs)\|(55|130|137|140)|Display\|4101|(nvlddmkm|amdkmdag|amdwddmg|amduw23g|igfx.*)\|(13|14|153|4101)|Microsoft-Windows-Kernel-Processor-Power\|37|Microsoft-Windows-MemoryDiagnostics-Results\|(1101|1102|1201|1202)|(volmgr|Volmgr)\|(46|161|162)|(EventLog|Microsoft-Windows-Eventlog)\|(104|6008)|Microsoft-Windows-WindowsUpdateClient\|20)$'
$ids=@(@(1,7,11,13,14,15,17,18,19,20,37),@(46,47,51,52,55,104,129,130,137,140),@(153,154,157,161,162,1101,1102,1201,1202,4101,6008))
$raw=foreach($s in $ids){ Get-WinEvent -FilterHashtable @{LogName='System';Id=$s;StartTime=$since} -MaxEvents 6000 | Where-Object { ($_.ProviderName+'|'+$_.Id) -match $allow } }
$bug=@(Get-WinEvent -FilterHashtable @{LogName='System';Id=1001;StartTime=$since} -MaxEvents 300 | Where-Object { $_.ProviderName -match 'WER-SystemErrorReporting|BugCheck' } | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); code=(P $_ 0); dump=(P $_ 1); m=(Msg $_) } })
$pow=@(Get-WinEvent -FilterHashtable @{LogName='System';Id=41;StartTime=$since} -MaxEvents 300 | Where-Object { $_.ProviderName -eq 'Microsoft-Windows-Kernel-Power' } | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); code=(P $_ 0); button=(P $_ 6) } })
$app=@(Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000,1002;StartTime=$since} -MaxEvents 2000 | Where-Object { $_.ProviderName -in 'Application Error','Application Hang' })
$apps=@($app | Group-Object { (P $_ 0)+'|'+$_.Id } | Sort-Object Count -Descending | Select-Object -First 25 | ForEach-Object { $f=$_.Group[0]; $mod=''; if($f.Id -eq 1000){ $mod=[string](($_.Group | Group-Object { P $_ 3 } | Sort-Object Count -Descending | Select-Object -First 1).Name) }; [ordered]@{ app=(P $f 0); hang=($f.Id -eq 1002); n=$_.Count; module=$mod; last=(U $f.TimeCreated) } })
$live=@(Get-WinEvent -FilterHashtable @{LogName='Application';ProviderName='Windows Error Reporting';Id=1001;StartTime=$since} -MaxEvents 3000 | Where-Object { (P $_ 2) -eq 'LiveKernelEvent' } | Select-Object -First 200 | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); code=(P $_ 5) } })
$errS=EvGroup @(Get-WinEvent -FilterHashtable @{LogName='System';Level=1,2;StartTime=$since} -MaxEvents 3000)
$errA=EvGroup @(Get-WinEvent -FilterHashtable @{LogName='Application';Level=1,2;StartTime=$since} -MaxEvents 2000)
$errU=EvGroup @(Get-WinEvent -FilterHashtable @{LogName='Setup';Level=1,2;StartTime=$since} -MaxEvents 300)
$sec=$null
if($admin){ $sec=[ordered]@{ failed=@(Get-WinEvent -FilterHashtable @{LogName='Security';Id=4625;StartTime=$since} -MaxEvents 5000).Count; cleared=@(Get-WinEvent -FilterHashtable @{LogName='Security';Id=1102;StartTime=$since} -MaxEvents 20 | ForEach-Object { U $_.TimeCreated }) } }
$tasks=@(Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' -and $_.State -ne 'Disabled' } | Select-Object -First 80 | ForEach-Object { $x=$_ | Get-ScheduledTaskInfo; [ordered]@{ name=$_.TaskName; run=(@($_.Actions | ForEach-Object { ([string]$_.Execute+' '+[string]$_.Arguments).Trim() }) -join '; '); result=[int64]$x.LastTaskResult; last=[int64]$(if($x.LastRunTime -and $x.LastRunTime.Year -gt 2000){U $x.LastRunTime}else{0}) } })
$chg=@()
$chg+=@(Get-WinEvent -FilterHashtable @{LogName='System';Id=20001,20003;StartTime=$since} -MaxEvents 400 | Where-Object { $_.ProviderName -eq 'Microsoft-Windows-UserPnp' } | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); k='driver'; n=((Msg $_) -replace '^.*?(\S+\.inf).*$','$1'); d=(Msg $_) } })
$chg+=@(Get-WinEvent -FilterHashtable @{LogName='System';Id=19;StartTime=$since} -MaxEvents 400 | Where-Object { $_.ProviderName -eq 'Microsoft-Windows-WindowsUpdateClient' } | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); k='update'; n=(P $_ 0); d='' } })
$chg+=@(Get-WinEvent -FilterHashtable @{LogName='System';Id=7045;StartTime=$since} -MaxEvents 400 | Where-Object { (P $_ 2) -match 'kernel|jądra|jadra' -or (P $_ 1) -match '\.sys' } | ForEach-Object { [ordered]@{ t=(U $_.TimeCreated); k='driver'; n=(P $_ 0); d=(P $_ 1) } })
foreach($r in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'){ $chg+=@(Get-ItemProperty $r | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and [string]$_.InstallDate -match '^20\d{6}$' } | ForEach-Object { $dt=[datetime]::MinValue; if([datetime]::TryParseExact([string]$_.InstallDate,'yyyyMMdd',[Globalization.CultureInfo]::InvariantCulture,'None',[ref]$dt) -and $dt -ge $since.Date){ [ordered]@{ t=(U $dt.AddHours(12)); k='program'; n=[string]$_.DisplayName; d=[string]$_.DisplayVersion; day=$true } } }) }
$chg=@($chg | Sort-Object { $_.t } -Descending | Select-Object -First 400)
$cc=Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CrashControl'
$old=Get-WinEvent -LogName System -Oldest -MaxEvents 1
$rel=Get-CimInstance Win32_ReliabilityStabilityMetrics | Sort-Object TimeGenerated -Descending | Select-Object -First 1
ConvertTo-Json -Depth 6 -Compress -InputObject ([ordered]@{ admin=$admin; now=(U (Get-Date)); oldest=(U $old.TimeCreated); bugchecks=$bug; power=$pow; signals=@(EvGroup $raw); apps=$apps; live=$live; system=@($errS); application=@($errA); setup=@($errU); security=$sec; tasks=$tasks; changes=$chg; dumpEnabled=$cc.CrashDumpEnabled; autoReboot=$cc.AutoReboot; stability=$rel.SystemStabilityIndex })
"#;

pub fn events(days: u32) -> Result<Value, String> {
    let days = days.clamp(1, 730);
    let mut out = ps_json(&SCRIPT.replace("__DAYS__", &days.to_string()))?;
    if !out.is_object() {
        return Err("Windows nie zwrócił dziennika zdarzeń.".into());
    }
    let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
    let (dumps, access) = read_dumps(&Path::new(&root).join("Minidump"));
    out["dumps"] = json!(dumps);
    out["dumpAccess"] = json!(access);
    out["days"] = json!(days);
    Ok(out)
}

/// Najnowsze zrzuty z folderu. Drugi element: czy folder dało się odczytać.
fn read_dumps(dir: &Path) -> (Vec<Value>, bool) {
    if !dir.exists() {
        return (vec![], true);
    }
    let Ok(rd) = std::fs::read_dir(dir) else { return (vec![], false) };
    let mut files: Vec<_> = rd
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("dmp")))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let mut ok = true;
    let mut out = vec![];
    for (time, path) in files.into_iter().take(60) {
        let mut buf = vec![];
        match std::fs::File::open(&path) {
            Ok(f) => {
                if f.take(4 * 1024 * 1024).read_to_end(&mut buf).is_err() {
                    ok = false;
                    continue;
                }
            }
            Err(_) => {
                ok = false;
                continue;
            }
        }
        if let Some(mut v) = parse_dump(&buf) {
            v["file"] = json!(path.file_name().map(|x| x.to_string_lossy().to_string()));
            v["t"] = json!(time.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0));
            out.push(v);
        }
    }
    (out, ok)
}

fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    b.get(at..at.checked_add(4)?).map(|x| u32::from_le_bytes(x.try_into().unwrap()))
}
fn u64_at(b: &[u8], at: usize) -> Option<u64> {
    b.get(at..at.checked_add(8)?).map(|x| u64::from_le_bytes(x.try_into().unwrap()))
}
/// DUMP_STRING: liczba znaków, potem UTF-16.
fn name_at(b: &[u8], at: usize) -> Option<String> {
    let n = u32_at(b, at)? as usize;
    if n == 0 || n > 260 {
        return None;
    }
    let raw = b.get(at + 4..at + 4 + n * 2)?;
    let s = String::from_utf16(&raw.chunks(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect::<Vec<_>>()).ok()?;
    let s = s.trim_end_matches('\0').rsplit(['\\', '/']).next()?.to_string();
    (s.len() > 1 && s.chars().all(|c| c.is_ascii_graphic() || c == ' ')).then_some(s)
}
const SYSTEM_MODULES: &[&str] = &["ntoskrnl.exe", "ntkrnlmp.exe", "hal.dll", "win32k.sys", "win32kbase.sys", "win32kfull.sys", "ntfs.sys", "fltmgr.sys", "tcpip.sys", "ndis.sys", "dxgkrnl.sys", "dxgmms2.sys", "watchdog.sys", "wdf01000.sys", "acpi.sys", "pci.sys", "storport.sys", "ci.dll", "cng.sys", "kd.dll", "kdcom.dll", "clipsp.sys", "bootvid.dll", "werkernel.sys", "mcupdate_genuineintel.dll", "mcupdate_authenticamd.dll", "intelppm.sys", "amdppm.sys"];

/// Kod błędu, parametry i podejrzany sterownik z 64-bitowego zrzutu jądra (układ TRIAGE_DUMP64).
/// Długość wpisu listy sterowników różni się między wersjami Windows, więc ustalamy ją z danych.
pub fn parse_dump(b: &[u8]) -> Option<Value> {
    if b.get(0..8)? != b"PAGEDU64" {
        return None;
    }
    let code = u32_at(b, 0x38)?;
    let params: Vec<u64> = (0..4).filter_map(|i| u64_at(b, 0x40 + i * 8)).collect();
    let build = u32_at(b, 0x0C)?;
    let (blamed, stack) = triage(b, &params).unwrap_or_default();
    Some(json!({ "code": code, "params": params.iter().map(|p| format!("0x{p:x}")).collect::<Vec<_>>(), "build": build, "driver": blamed, "stack": stack }))
}
fn triage(b: &[u8], params: &[u64]) -> Option<(Option<String>, Vec<String>)> {
    const T: usize = 0x2000;
    let f = |i: usize| u32_at(b, T + i * 4).map(|x| x as usize);
    let (stack_at, stack_len, list, count) = (f(10)?, f(11)?, f(12)?, f(13)?);
    let (pool, pool_len, broken) = (f(14)?, f(15)?, f(16)?);
    let named = (broken >= pool && broken < pool.checked_add(pool_len)?).then(|| name_at(b, broken)).flatten();
    if !(2..=2000).contains(&count) || pool >= b.len() {
        return Some((named, vec![]));
    }
    let entry = |stride: usize, i: usize| -> Option<(u64, u64, String)> {
        let at = list + stride * i;
        let name = u32_at(b, at)? as usize;
        if name < pool || name >= pool + pool_len {
            return None;
        }
        let base = u64_at(b, at + 8 + 0x30)?;
        let size = u32_at(b, at + 8 + 0x40)? as u64;
        (base >> 47 == 0x1_FFFF && base % 0x1000 == 0 && size > 0 && size < 0x2000_0000).then_some(())?;
        Some((base, size, name_at(b, name)?))
    };
    let probe = count.min(12);
    let stride = (0x58..=0x140).step_by(8).find(|s| (0..probe).all(|i| entry(*s, i).is_some()));
    let Some(stride) = stride else { return Some((named, vec![])) };
    let mods: Vec<_> = (0..count).filter_map(|i| entry(stride, i)).collect();
    let owner = |a: u64| mods.iter().find(|m| a >= m.0 && a < m.0 + m.1).map(|m| m.2.clone());
    let third = |n: &String| !SYSTEM_MODULES.contains(&n.to_ascii_lowercase().as_str());
    let mut stack: Vec<String> = vec![];
    let end = (stack_at + stack_len.min(0x10000)).min(b.len());
    for at in (stack_at..end.saturating_sub(7)).step_by(8) {
        if let Some(n) = u64_at(b, at).and_then(owner).filter(third) {
            if !stack.contains(&n) {
                stack.push(n);
            }
        }
    }
    stack.truncate(6);
    let by_param = params.iter().filter_map(|p| owner(*p)).find(third);
    Some((named.or(by_param), stack))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn put32(b: &mut [u8], at: usize, v: u32) { b[at..at + 4].copy_from_slice(&v.to_le_bytes()); }
    fn put64(b: &mut [u8], at: usize, v: u64) { b[at..at + 8].copy_from_slice(&v.to_le_bytes()); }
    fn sample(stride: usize, broken: bool) -> Vec<u8> {
        let mut b = vec![0u8; 0x8000];
        b[..8].copy_from_slice(b"PAGEDU64");
        put32(&mut b, 0x0C, 26100);
        put32(&mut b, 0x38, 0xD1);
        let base = 0xFFFF_F800_1000_0000u64;
        put64(&mut b, 0x40, 8);
        put64(&mut b, 0x58, base + 0x20_0000 + 0x1234);
        let names = ["ntoskrnl.exe", "Ntfs.sys", "nvlddmkm.sys", "rtwlane.sys"];
        let (list, pool, stack) = (0x3000, 0x5000, 0x6000);
        for (i, v) in [stack, 64, list, names.len(), pool, 0x400].into_iter().enumerate() { put32(&mut b, 0x2000 + (10 + i) * 4, v as u32); }
        let mut at = pool;
        for (i, n) in names.iter().enumerate() {
            put32(&mut b, at, n.len() as u32);
            for (k, c) in n.encode_utf16().enumerate() { b[at + 4 + k * 2..at + 6 + k * 2].copy_from_slice(&c.to_le_bytes()); }
            let e = list + stride * i;
            put32(&mut b, e, at as u32);
            put64(&mut b, e + 8 + 0x30, base + 0x10_0000 * i as u64);
            put32(&mut b, e + 8 + 0x40, 0x8_0000);
            if broken && i == 3 { put32(&mut b, 0x2000 + 64, at as u32); }
            at += 0x40;
        }
        put64(&mut b, stack, base + 0x30_0010);
        put64(&mut b, stack + 8, base + 0x10);
        put64(&mut b, stack + 16, 0x1234);
        b
    }
    #[test]
    fn dump_points_to_driver() {
        for stride in [0x90, 0xA8, 0xB0] {
            let v = parse_dump(&sample(stride, false)).unwrap();
            assert_eq!(v["code"], 0xD1);
            assert_eq!(v["build"], 26100);
            assert_eq!(v["driver"], "nvlddmkm.sys");
            assert_eq!(v["stack"], json!(["rtwlane.sys"]));
        }
        assert_eq!(parse_dump(&sample(0xA8, true)).unwrap()["driver"], "rtwlane.sys");
    }
    #[test]
    fn damaged_dump_is_harmless() {
        assert!(parse_dump(b"").is_none());
        assert!(parse_dump(&[0u8; 0x3000]).is_none());
        let full = sample(0xA8, true);
        for n in [8, 0x38, 0x5F, 0x2010, 0x2044, 0x3001, 0x5003, 0x6004] { let _ = parse_dump(&full[..n]); }
        let mut noisy = full.clone();
        for i in 0x2000..0x2048 { noisy[i] = 0xFF; }
        assert_eq!(parse_dump(&noisy).unwrap()["driver"], Value::Null);
    }
    #[test]
    fn dumps_from_folder() {
        let d = std::env::temp_dir().join(format!("paker-dmp-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a.dmp"), sample(0xA8, false)).unwrap();
        std::fs::write(d.join("b.txt"), "x").unwrap();
        let (v, ok) = read_dumps(&d);
        std::fs::remove_dir_all(&d).unwrap();
        assert!(ok && v.len() == 1 && v[0]["file"] == "a.dmp");
        assert!(read_dumps(Path::new("/nie-ma-takiego")).1);
    }
    #[cfg(windows)]
    #[test]
    fn event_log_on_windows() {
        // Na maszynie GitHub Actions dopisujemy sztuczne zdarzenia, żeby sprawdzić cały tor; na zwykłym komputerze test tylko czyta.
        let ci = std::env::var("GITHUB_ACTIONS").is_ok();
        if ci {
            crate::run_ps("New-EventLog -LogName System -Source BugCheck; Write-EventLog -LogName System -Source BugCheck -EventId 1001 -EntryType Error -Message '0x00000116 (0x1, 0x2)'; 1..3 | ForEach-Object { Write-EventLog -LogName System -Source disk -EventId 7 -EntryType Error -Message 'test' }; 'ok'").unwrap();
        }
        let v = events(30).unwrap();
        if ci {
            assert!(v["bugchecks"].as_array().unwrap().iter().any(|b| b["code"].as_str().unwrap().contains("0x00000116")), "{v}");
            assert!(v["signals"].as_array().unwrap().iter().any(|b| b["p"].as_str().unwrap().eq_ignore_ascii_case("disk") && b["i"] == 7 && b["n"] == 3), "{v}");
            assert!(v["system"].as_array().unwrap().len() >= 2, "{v}");
            println!("ZMIANY {}", v["changes"].as_array().unwrap().iter().take(12).map(|x| x.to_string()).collect::<Vec<_>>().join("\n"));
        }
        println!("{}", serde_json::to_string(&v).unwrap().chars().take(3000).collect::<String>());
        assert!(v["now"].as_i64().unwrap() > 1_700_000_000);
        assert!(v["oldest"].as_i64().is_some());
        for k in ["bugchecks", "power", "signals", "apps", "system", "application", "tasks", "dumps", "changes"] { assert!(v[k].is_array(), "{k}"); }
        for s in v["system"].as_array().unwrap() { assert!(s["n"].as_u64().unwrap() >= 1 && s["p"].is_string() && s["times"].is_array()); }
    }
}
