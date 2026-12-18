### 0.1.16 – bezpieczeństwo diagnostyki i aktualizacji

- Test nośnika tworzy unikalny plik z automatycznym usunięciem po zamknięciu uchwytu Windows. Nie nadpisuje starego pliku testowego ani nie otwiera ponownie pliku po nazwie.
- Sprawdzanie GUID wybranego woluminu, wolnego miejsca, limitu FAT32 oraz osobne potwierdzenie zapisu. Test pliku nie potwierdza pełnej pojemności. Na wadliwym/nośniku o sfałszowanej pojemności także zwykły zapis może uszkodzić dane; używaj pustego nośnika lub kopii zapasowej.
- Brak danych SMART, baterii lub temperatury nie jest potwierdzeniem dobrego stanu. Test CPU kończy się przy odczytanej temperaturze 95°C, a wynik przerwanego testu jest niepełny.
- Uprawnienia kamery i mikrofonu Android ograniczone do lokalnej strony aplikacji.
- Spójna wersja Windows/Android, porównanie certyfikatu APK i versionCode z poprzednim wydaniem, gotowe obie platformy przed publikacją. Dołączono sumy SHA-256.

Test na fizycznym dysku i telefonie nadal wymaga wykonania w realnym sprzęcie; testy CI nie formatują nośników.
