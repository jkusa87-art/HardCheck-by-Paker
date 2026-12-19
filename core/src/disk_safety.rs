//! Testy zapisują wyłącznie do nowego pliku i używają tego samego uchwytu do odczytu.
use std::fs::{File, OpenOptions};
use std::io;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

const MIB: u64 = 1024 * 1024;
static NEXT_FILE: AtomicU64 = AtomicU64::new(0);

pub fn max_test_mb(free: u64, fs: &str) -> u64 {
    // Pozostaw 10% aktualnie wolnego miejsca, co najmniej 256 MiB.
    let reserve = (free / 10).max(256 * MIB);
    let fs_limit = if fs.eq_ignore_ascii_case("fat32") || fs.eq_ignore_ascii_case("fat") {
        4088 // mniej niż 4 GiB i wielokrotność bloku 8 MiB
    } else { 16384 };
    ((free.saturating_sub(reserve) / MIB).min(fs_limit) / 8) * 8
}

pub fn validate_size(size_mb: u64, limit: u64) -> Result<(), String> {
    if !(64..=16384).contains(&size_mb) || size_mb % 8 != 0 {
        return Err("Nieprawidłowy rozmiar testu (64–16384 MiB, wielokrotność 8 MiB).".into());
    }
    if size_mb > limit {
        return Err("Za mało wolnego miejsca lub ograniczenie systemu plików. Zmniejsz rozmiar testu.".into());
    }
    Ok(())
}

pub fn new_test_file(dir: &Path) -> io::Result<File> {
    for _ in 0..32 {
        let id = NEXT_FILE.fetch_add(1, Ordering::Relaxed);
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
        let path = dir.join(format!("hardcheck-{}-{stamp:x}-{id:x}.tmp", std::process::id()));
        let mut options = OpenOptions::new();
        options.read(true).write(true).create_new(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            // Windows: nie pozwalaj innemu procesowi wymienić otwartego pliku.
            // DELETE + FILE_FLAG_DELETE_ON_CLOSE usuwa go po zamknięciu uchwytu,
            // a nie przez późniejsze usuwanie ścieżki.
            options.access_mode(0x8000_0000 | 0x4000_0000 | 0x0001_0000)
                .share_mode(0).custom_flags(0x0400_0000);
        }
        let file = match options.open(&path) {
            Ok(f) => f,
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        };
        #[cfg(unix)]
        {
            // Odpinamy świeżo utworzony wpis; uchwyt pozostaje ważny do końca
            // testu. Wydawana aplikacja desktop obsługuje Windows.
            std::fs::remove_file(&path)?;
        }
        return Ok(file);
    }
    Err(io::Error::new(io::ErrorKind::AlreadyExists, "Nie udało się utworzyć unikalnego pliku testowego"))
}

#[cfg(windows)]
mod windows {
    use std::path::PathBuf;
    use std::ptr::null_mut;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetDriveTypeW(root: *const u16) -> u32;
        fn GetVolumeNameForVolumeMountPointW(root: *const u16, name: *mut u16, len: u32) -> i32;
        fn GetDiskFreeSpaceExW(path: *const u16, free: *mut u64, total: *mut u64, total_free: *mut u64) -> i32;
        fn GetVolumeInformationW(root: *const u16, label: *mut u16, label_len: u32,
            serial: *mut u32, max_component: *mut u32, flags: *mut u32, fs: *mut u16, fs_len: u32) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(Some(0)).collect() }
    fn from_wide(b: &[u16]) -> String { String::from_utf16_lossy(&b[..b.iter().position(|&x| x == 0).unwrap_or(b.len())]) }

    pub fn volume_id(root: &str) -> Option<String> {
        let bytes = root.as_bytes();
        if bytes.len() != 3 || !bytes[0].is_ascii_alphabetic() || bytes[1] != b':' || bytes[2] != b'\\' {
            return None;
        }
        let root = wide(root);
        let mut name = [0u16; 128];
        unsafe {
            if !matches!(GetDriveTypeW(root.as_ptr()), 2 | 3) ||
                GetVolumeNameForVolumeMountPointW(root.as_ptr(), name.as_mut_ptr(), name.len() as u32) == 0 {
                return None;
            }
        }
        let name = from_wide(&name);
        if !name.starts_with(r"\\?\Volume{") || !name.ends_with("}\\") { return None; }
        Some(name)
    }

    // Identyfikator pochodzi z WinAPI, a nie z tekstu podanego przez renderer.
    // Używamy ścieżki GUID, nie litery, która może zostać przydzielona innemu dyskowi.
    pub fn resolve_target(root: &str, expected: &str) -> Result<(PathBuf, u64), String> {
        let id = volume_id(root).ok_or("Nie można potwierdzić lokalnego woluminu.")?;
        if expected.is_empty() || !id.eq_ignore_ascii_case(expected) {
            return Err("Wolumin zmienił się od wyboru. Odśwież listę dysków.".into());
        }
        let path = wide(&id);
        let mut free = 0u64;
        let mut fs = [0u16; 32];
        unsafe {
            if GetDiskFreeSpaceExW(path.as_ptr(), &mut free, null_mut(), null_mut()) == 0 ||
                GetVolumeInformationW(path.as_ptr(), null_mut(), 0, null_mut(), null_mut(), null_mut(), fs.as_mut_ptr(), fs.len() as u32) == 0 {
                return Err("Nie można ustalić wolnego miejsca i systemu plików.".into());
            }
        }
        let fs = from_wide(&fs);
        if !["NTFS", "exFAT", "FAT32", "FAT", "ReFS"].iter().any(|x| fs.eq_ignore_ascii_case(x)) {
            return Err("Nieobsługiwany lub nierozpoznany system plików.".into());
        }
        Ok((PathBuf::from(id), super::max_test_mb(free, &fs)))
    }
}
#[cfg(windows)]
pub use windows::{resolve_target, volume_id};

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn safety_limits() {
        assert_eq!(max_test_mb(128 * MIB, "NTFS"), 0);
        assert_eq!(max_test_mb(512 * MIB, "NTFS"), 256);
        assert_eq!(max_test_mb(64 * 1024 * MIB, "FAT32"), 4088);
        assert_eq!(max_test_mb(64 * 1024 * MIB, "NTFS"), 16384);
        assert!(validate_size(63, 16384).is_err());
        assert!(validate_size(65, 16384).is_err());
        assert!(validate_size(4096, 4088).is_err());
        assert!(validate_size(64, 0).is_err());
        assert!(validate_size(64, 64).is_ok());
    }
}
