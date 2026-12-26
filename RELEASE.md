## HardCheck by Paker 0.1.34

Jeśli komponent WebView2 nie jest zainstalowany, instalator sprawdza poprawność podpisu Microsoftu przed uruchomieniem pobranego komponentu. Nie omija polityki wykonywania PowerShell. W przypadku błędu zatrzymuje instalację przed zmianą plików programu.

If WebView2 is missing, the installer validates the Microsoft Authenticode signature before running the downloaded component. It does not bypass PowerShell execution policy and stops before replacing app files on failure.
