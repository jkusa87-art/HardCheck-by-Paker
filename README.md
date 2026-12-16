# HardCheck by Paker: wersja desktop (Windows)

Ten sam interfejs co wersja webowa (`web/`), plus moduły natywne, których przeglądarka nie widzi:
pełna specyfikacja (płyta, BIOS, numery seryjne, moduły RAM), **zdrowie dysków i SMART**, **zdrowie baterii** (pojemność, cykle),
**porty USB i monitory (HDMI/DP/VGA)**, **test RAM**, **taktowanie i temperatura CPU pod obciążeniem**, **szybkość i wiarygodność dysku/pendrive'a**.

## Struktura
- `core/` – biblioteka Rust `hardcheck-core` (sysinfo, PowerShell/WMI, smartctl). Ma testy: `cargo test -p hardcheck-core`.
- `src-tauri/` – aplikacja Tauri v2 (cienkie komendy nad `core`).
- `web/` – interfejs. `native.js` dokłada moduły natywne, w przeglądarce są wyszarzone.
- `.github/workflows/build.yml` – buduje instalator NSIS `HardCheck-Windows.exe` na `windows-latest`.

## Jak zbudować instalator (bez instalowania czegokolwiek u siebie)
1. Utwórz repozytorium (np. `HardCheck-by-Paker`) i wrzuć do niego zawartość tego folderu.
2. Actions → „Build Windows installer” → Run workflow (plik `HardCheck-Windows.exe` pojawi się w artefaktach).
3. Wydanie: `git tag v0.1.0 && git push --tags`. Workflow dołączy instalator do Releases.

## Budowanie lokalnie (Windows)
```
npm install
npx tauri icon app-icon.png
npx tauri build --bundles nsis
```
Wymaga Rust (stable), Node 22 i WebView2 (jest w Windows 10/11).

## Uwagi
- Pełny SMART (sektory, błędy) wymaga zainstalowanego `smartctl` (smartmontools) i uruchomienia HardCheck jako administrator. Bez tego pokazujemy dane z Windows (stan, zużycie, godziny, błędy).
- Temperatury CPU: Windows często ukrywa czujniki bez uprawnień administratora. Wtedy test pokazuje wydajność i MHz, a temperaturę oznacza „niedostępna”.
- Test RAM sprawdza przydzielony blok pamięci. Nie zastępuje MemTest86.
- Odczyty z WMI/PowerShell nie były uruchamiane na prawdziwym Windows w czasie tworzenia (środowisko Linux): pierwszy test na laptopie może wymagać drobnych poprawek.

## Standard

Program trzyma się [standardu programów Paker](https://jkusa87-art.github.io/STANDARD.md): instalator, ikona i animacja, 14 języków, motyw, pasek banerowy.
