# HardCheck by Paker: wersja desktop (Windows)

[English](README.en.md)

Ten sam interfejs co wersja webowa (`web/`), plus moduły natywne, których przeglądarka nie widzi:
pełna specyfikacja (płyta, BIOS, numery seryjne, moduły RAM), **zdrowie dysków i SMART**, **zdrowie baterii** (pojemność, cykle),
**porty USB i monitory (HDMI/DP/VGA)**, **test RAM**, **taktowanie i temperatura CPU pod obciążeniem**, **szybkość i wiarygodność dysku/pendrive'a**.

## Struktura
- `core/` – biblioteka Rust `hardcheck-core` (sysinfo, PowerShell/WMI, smartctl). Ma testy: `cargo test -p hardcheck-core`.
- `src-tauri/` – aplikacja Tauri v2 (cienkie komendy nad `core`).
- `web/` – interfejs. `native.js` dokłada moduły natywne, w przeglądarce są wyszarzone.
- `.github/workflows/build.yml` – buduje instalator NSIS `HardCheck-Windows.exe` na `windows-latest`.

## Jak zbudować i opublikować

- Zmiany wersji w `core/Cargo.toml`, `src-tauri/Cargo.toml`, `Cargo.lock`, `src-tauri/tauri.conf.json` i `package.json` muszą być spójne.
- Pull request buduje Windows oraz Android i wykonuje testy. Gałąź `wydaj-vX.Y.Z` lub odpowiadający wersji tag publikuje komplet instalatorów dopiero po zaliczeniu obu zadań.
- Wydanie Android wymaga dotychczasowego klucza podpisującego. CI porównuje podpis i numer wersji z poprzednim wydaniem, bez publikacji APK podpisanego kluczem testowym.
- Test prędkości używa tylko nowego pliku z usuwaniem po zamknięciu uchwytu. Zostawia co najmniej 256 MiB lub 10% wolnego miejsca. Nie jest pełnym testem pojemności; na fałszywym lub awaryjnym nośniku zwykły zapis może uszkodzić dane. Najpierw wykonaj kopię zapasową.

## Budowanie lokalnie (Windows)
```
npm install
npx tauri icon app-icon.png
npx tauri build --no-bundle
```
Wymaga Rust (stable), Node 22 i WebView2 (jest w Windows 10/11).

## Uwagi
- Pełny SMART (sektory, błędy) wymaga zainstalowanego `smartctl` (smartmontools) i uruchomienia HardCheck jako administrator. Bez tego pokazujemy dane z Windows (stan, zużycie, godziny, błędy).
- Temperatury CPU: Windows często ukrywa czujniki bez uprawnień administratora. Wtedy test pokazuje wydajność i MHz, a stan termiczny oznacza nieznany. Przy odczytanej temperaturze 95°C test jest przerywany.
- Test RAM sprawdza przydzielony blok pamięci. Nie zastępuje MemTest86.
- Odczyty z WMI/PowerShell nie były uruchamiane na prawdziwym Windows w czasie tworzenia (środowisko Linux): pierwszy test na laptopie może wymagać drobnych poprawek.

## Standard

Program trzyma się [standardu programów Paker](https://jkusa87-art.github.io/STANDARD.md): instalator, ikona i animacja, 14 języków, motyw, pasek banerowy.
