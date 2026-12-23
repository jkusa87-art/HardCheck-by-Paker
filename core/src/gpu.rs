//! Temperatura, wentylator i pobór mocy kart graficznych z tego samego źródła co Menedżer zadań Windows (D3DKMT). Tylko odczyt.
use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct GpuState {
    pub name: String,
    #[serde(rename = "tempC")]
    pub temp_c: Option<f32>,
    #[serde(rename = "fanRpm")]
    pub fan_rpm: Option<u32>,
    #[serde(rename = "powerPct")]
    pub power_pct: Option<f32>,
}

/// Sterowniki, które nie znają czujnika, zwracają zero. Zero i wartości absurdalne traktujemy jak brak danych.
fn clean(temp_deci: u32, fan: u32, power_deci: u32) -> (Option<f32>, Option<u32>, Option<f32>) {
    let t = temp_deci as f32 / 10.0;
    let p = power_deci as f32 / 10.0;
    ((t > 5.0 && t < 130.0).then_some(t), (fan > 0 && fan < 20_000).then_some(fan), (p > 0.0 && p <= 400.0).then_some(p))
}

#[cfg(windows)]
mod sys {
    use super::{clean, GpuState};
    use std::ffi::c_void;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct AdapterInfo { handle: u32, luid_low: u32, luid_high: i32, sources: u32, move_regions: i32 }
    #[repr(C)]
    struct EnumAdapters2 { count: u32, adapters: *mut AdapterInfo }
    #[repr(C)]
    struct QueryAdapterInfo { handle: u32, kind: u32, data: *mut c_void, size: u32 }
    #[repr(C)]
    struct CloseAdapter { handle: u32 }
    #[repr(C)]
    #[derive(Default)]
    struct PerfData { index: u32, mem_freq: u64, mem_max: u64, mem_max_oc: u64, mem_bw: u64, pcie_bw: u64, fan: u32, power: u32, temp: u32, state: u8 }

    #[link(name = "gdi32")]
    extern "system" {
        fn D3DKMTEnumAdapters2(p: *mut EnumAdapters2) -> i32;
        fn D3DKMTQueryAdapterInfo(p: *mut QueryAdapterInfo) -> i32;
        fn D3DKMTCloseAdapter(p: *const CloseAdapter) -> i32;
    }
    const REGISTRY_INFO: u32 = 8;
    const PERF_DATA: u32 = 62;

    pub fn read() -> Vec<GpuState> {
        let mut out: Vec<GpuState> = vec![];
        let mut list = [AdapterInfo::default(); 16];
        let mut e = EnumAdapters2 { count: list.len() as u32, adapters: list.as_mut_ptr() };
        // SAFETY: bufor ma 16 wpisów, a system zapisuje najwyżej tyle, ile podano w count.
        if unsafe { D3DKMTEnumAdapters2(&mut e) } != 0 {
            return out;
        }
        for a in list.iter().take((e.count as usize).min(list.len())) {
            let mut text = [0u16; 4 * 260];
            let mut q = QueryAdapterInfo { handle: a.handle, kind: REGISTRY_INFO, data: text.as_mut_ptr().cast(), size: std::mem::size_of_val(&text) as u32 };
            // SAFETY: rozmiar i wskaźnik opisują ten sam, żywy bufor.
            let named = unsafe { D3DKMTQueryAdapterInfo(&mut q) } == 0;
            let mut p = PerfData::default();
            let mut q = QueryAdapterInfo { handle: a.handle, kind: PERF_DATA, data: (&mut p as *mut PerfData).cast(), size: std::mem::size_of::<PerfData>() as u32 };
            // SAFETY: jak wyżej, struktura ma układ C zgodny z d3dkmthk.h.
            let has = unsafe { D3DKMTQueryAdapterInfo(&mut q) } == 0;
            // SAFETY: uchwyt pochodzi z D3DKMTEnumAdapters2 i jest zamykany raz.
            unsafe { D3DKMTCloseAdapter(&CloseAdapter { handle: a.handle }) };
            let name = String::from_utf16_lossy(&text[..260]).split('\0').next().unwrap_or("").trim().to_string();
            if !named || name.is_empty() || name.contains("Basic Render") {
                continue;
            }
            let (temp_c, fan_rpm, power_pct) = if has { clean(p.temp, p.fan, p.power) } else { (None, None, None) };
            let g = GpuState { name, temp_c, fan_rpm, power_pct };
            if !out.contains(&g) {
                out.push(g);
            }
        }
        out
    }
}
#[cfg(not(windows))]
mod sys {
    pub fn read() -> Vec<super::GpuState> { vec![] }
}

pub fn gpus() -> Vec<GpuState> {
    sys::read()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn missing_sensor_is_not_zero_degrees() {
        assert_eq!(clean(0, 0, 0), (None, None, None));
        assert_eq!(clean(655, 1500, 423), (Some(65.5), Some(1500), Some(42.3)));
        assert_eq!(clean(9999, 99_999, 99_999), (None, None, None));
    }
    #[test]
    fn reading_never_panics() {
        println!("GPU: {:?}", gpus());
    }
}
