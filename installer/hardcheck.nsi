; Instalator „HardCheck by Paker” – NSIS 3, kodowanie UTF-8
Unicode true
ManifestDPIAware true
!define APPNAME "HardCheck by Paker"
!define EXE "HardCheck.exe"
!ifndef VERSION
  !define VERSION "0.1.39"
!endif
!ifndef SRCDIR
  !define SRCDIR "..\target\release"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PakerHardCheck"

OutFile "HardCheck-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\HardCheck by Paker"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalator ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 PakerSoft (pakersoft.com) – licencja GPL v3"
VIAddVersionKey "CompanyName" "Paker"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "skroty.nsh"
!include "StrFunc.nsh"
${StrStr}
${UnStrStr}

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_ABORTWARNING
!define MUI_LANGDLL_REGISTRY_ROOT "HKLM"
!define MUI_LANGDLL_REGISTRY_KEY "Software\Paker\HardCheck"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"

!define MUI_WELCOMEPAGE_TITLE "$(T_WELCOME)"
!define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)"

!insertmacro MUI_PAGE_WELCOME
Page custom LangPageShow LangPageLeave

!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "$(T_FINISH)"
!define MUI_FINISHPAGE_TEXT "$(T_FINISH_TEXT)"
!define MUI_FINISHPAGE_RUN ""
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!define MUI_FINISHPAGE_RUN_FUNCTION RunApp
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishImgShow
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Dutch"
!insertmacro MUI_LANGUAGE "Czech"
!insertmacro MUI_LANGUAGE "Slovak"
!insertmacro MUI_LANGUAGE "Ukrainian"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "SimpChinese"
!include "langpage.nsh"
!insertmacro MUI_RESERVEFILE_LANGDLL

; Nazwa widoczna w języku systemu; plik programu, folder i klucz odinstalowania zostają bez zmian.
LangString APPTITLE ${LANG_ENGLISH} "HardCheck by Paker"
LangString APPTITLE ${LANG_POLISH} "Test Sprzętu by Paker"
LangString APPTITLE ${LANG_GERMAN} "Hardware-Test by Paker"
LangString APPTITLE ${LANG_FRENCH} "Test du matériel by Paker"
LangString APPTITLE ${LANG_SPANISH} "Prueba de hardware by Paker"
LangString APPTITLE ${LANG_ITALIAN} "Test hardware by Paker"
LangString APPTITLE ${LANG_PORTUGUESEBR} "Teste de hardware by Paker"
LangString APPTITLE ${LANG_DUTCH} "Hardwaretest by Paker"
LangString APPTITLE ${LANG_CZECH} "Test hardwaru by Paker"
LangString APPTITLE ${LANG_SLOVAK} "Test hardvéru by Paker"
LangString APPTITLE ${LANG_UKRAINIAN} "Перевірка обладнання by Paker"
LangString APPTITLE ${LANG_RUSSIAN} "Проверка оборудования by Paker"
LangString APPTITLE ${LANG_TURKISH} "Donanım Testi by Paker"
LangString APPTITLE ${LANG_SIMPCHINESE} "硬件检测 by Paker"
Name "$(APPTITLE)"
BrandingText "$(APPTITLE) ${VERSION}"

LangString T_WELCOME ${LANG_POLISH} "Test Sprzętu by Paker"
LangString T_WELCOME ${LANG_ENGLISH} "HardCheck by Paker"
LangString T_WELCOME_TEXT ${LANG_POLISH} "Darmowy program do sprawdzania sprzętu przed zakupem z rodziny Paker – bez konta.$\r$\n$\r$\nPełna specyfikacja, zdrowie dysków i SMART, bateria, porty USB i monitory, test RAM oraz obciążenie procesora.$\r$\n$\r$\nKliknij Dalej, aby kontynuować."
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "A free hardware checker for buying used from the Paker family – no account needed.$\r$\n$\r$\nFull specification, drive health and SMART, battery, USB ports and monitors, RAM test and CPU load.$\r$\n$\r$\nClick Next to continue."
LangString T_FINISH ${LANG_POLISH} "Gotowe"
LangString T_FINISH ${LANG_ENGLISH} "Done"
LangString T_FINISH_TEXT ${LANG_POLISH} "Test Sprzętu by Paker jest zainstalowany.$\r$\n$\r$\nProgram niczego nie wysyła z Twojego komputera. Przy uruchomieniu Windows zapyta o zgodę administratora – bez niej nie da się odczytać SMART i temperatur."
LangString T_FINISH_TEXT ${LANG_ENGLISH} "HardCheck by Paker is installed.$\r$\n$\r$\nThe program sends nothing from your computer. Windows asks for administrator consent at start – it is needed to read SMART and temperatures."
LangString T_RUN ${LANG_POLISH} "Uruchom Test Sprzętu by Paker"
LangString T_RUN ${LANG_ENGLISH} "Run HardCheck by Paker"
LangString M_X64 ${LANG_POLISH} "Ten program wymaga 64-bitowego Windows 10 lub 11."
LangString M_X64 ${LANG_ENGLISH} "This program requires 64-bit Windows 10 or 11."
LangString M_SHORTCUT ${LANG_POLISH} "Sprawdzi sprzęt przed zakupem"
LangString M_SHORTCUT ${LANG_ENGLISH} "Checks hardware before you buy"
LangString M_WV2 ${LANG_POLISH} "Instaluję składnik Microsoft WebView2 (wymagany do wyświetlania okna programu)…"
LangString M_WV2 ${LANG_ENGLISH} "Installing the Microsoft WebView2 component (needed to show the program window)…"
LangString T_WELCOME ${LANG_GERMAN} "Hardware-Test by Paker"
LangString T_WELCOME_TEXT ${LANG_GERMAN} "Hardware-Check vor dem Kauf: vollständige Spezifikation, Laufwerkszustand und SMART, Akku, USB-Anschlüsse und Monitore, RAM- und CPU-Tests.$\r$\n$\r$\nKlicken Sie auf Weiter."
LangString T_FINISH ${LANG_GERMAN} "Fertig"
LangString T_FINISH_TEXT ${LANG_GERMAN} "Hardware-Test by Paker wurde installiert.$\r$\n$\r$\nDas Programm sendet nichts von Ihrem Computer. Windows fragt beim Start nach der Administratorzustimmung – sie wird benötigt, um SMART und Temperaturen zu lesen."
LangString T_RUN ${LANG_GERMAN} "Hardware-Test by Paker starten"
LangString M_X64 ${LANG_GERMAN} "Dieses Programm benötigt Windows 10 oder 11 (64 Bit)."
LangString M_SHORTCUT ${LANG_GERMAN} "Prüft Hardware vor dem Kauf"
LangString M_WV2 ${LANG_GERMAN} "Microsoft-Komponente WebView2 wird installiert (zur Anzeige des Programmfensters erforderlich)…"
LangString T_WELCOME ${LANG_FRENCH} "Test du matériel by Paker"
LangString T_WELCOME_TEXT ${LANG_FRENCH} "Vérification du matériel avant achat : fiche technique complète, santé des disques et SMART, batterie, ports USB et écrans, tests de RAM et de CPU.$\r$\n$\r$\nCliquez sur Suivant pour continuer."
LangString T_FINISH ${LANG_FRENCH} "Terminé"
LangString T_FINISH_TEXT ${LANG_FRENCH} "Test du matériel by Paker est installé.$\r$\n$\r$\nLe programme n’envoie rien depuis votre ordinateur. Windows demande l’autorisation administrateur au démarrage – elle est nécessaire pour lire SMART et les températures."
LangString T_RUN ${LANG_FRENCH} "Lancer Test du matériel by Paker"
LangString M_X64 ${LANG_FRENCH} "Ce programme nécessite Windows 10 ou 11 en 64 bits."
LangString M_SHORTCUT ${LANG_FRENCH} "Vérifie le matériel avant l’achat"
LangString M_WV2 ${LANG_FRENCH} "Installation du composant Microsoft WebView2 (nécessaire pour afficher la fenêtre du programme)…"
LangString T_WELCOME ${LANG_SPANISH} "Prueba de hardware by Paker"
LangString T_WELCOME_TEXT ${LANG_SPANISH} "Revisión del hardware antes de comprar: especificaciones completas, salud del disco y SMART, batería, puertos USB y monitores, pruebas de RAM y CPU.$\r$\n$\r$\nHaz clic en Siguiente para continuar."
LangString T_FINISH ${LANG_SPANISH} "Listo"
LangString T_FINISH_TEXT ${LANG_SPANISH} "Prueba de hardware by Paker está instalado.$\r$\n$\r$\nEl programa no envía nada desde tu equipo. Windows pide permiso de administrador al iniciar: es necesario para leer SMART y las temperaturas."
LangString T_RUN ${LANG_SPANISH} "Ejecutar Prueba de hardware by Paker"
LangString M_X64 ${LANG_SPANISH} "Este programa requiere Windows 10 u 11 de 64 bits."
LangString M_SHORTCUT ${LANG_SPANISH} "Revisa el hardware antes de comprar"
LangString M_WV2 ${LANG_SPANISH} "Instalando el componente Microsoft WebView2 (necesario para mostrar la ventana del programa)…"
LangString T_WELCOME ${LANG_ITALIAN} "Test hardware by Paker"
LangString T_WELCOME_TEXT ${LANG_ITALIAN} "Controllo dell’hardware prima dell’acquisto: specifiche complete, salute del disco e SMART, batteria, porte USB e monitor, test di RAM e CPU.$\r$\n$\r$\nFai clic su Avanti per continuare."
LangString T_FINISH ${LANG_ITALIAN} "Fine"
LangString T_FINISH_TEXT ${LANG_ITALIAN} "Test hardware by Paker è installato.$\r$\n$\r$\nIl programma non invia nulla dal computer. All’avvio Windows chiede il consenso dell’amministratore: serve per leggere SMART e le temperature."
LangString T_RUN ${LANG_ITALIAN} "Avvia Test hardware by Paker"
LangString M_X64 ${LANG_ITALIAN} "Questo programma richiede Windows 10 o 11 a 64 bit."
LangString M_SHORTCUT ${LANG_ITALIAN} "Controlla l’hardware prima dell’acquisto"
LangString M_WV2 ${LANG_ITALIAN} "Installazione del componente Microsoft WebView2 (necessario per mostrare la finestra del programma)…"
LangString T_WELCOME ${LANG_PORTUGUESEBR} "Teste de hardware by Paker"
LangString T_WELCOME_TEXT ${LANG_PORTUGUESEBR} "Verificação do hardware antes da compra: especificações completas, saúde do disco e SMART, bateria, portas USB e monitores, testes de RAM e CPU.$\r$\n$\r$\nClique em Avançar para continuar."
LangString T_FINISH ${LANG_PORTUGUESEBR} "Concluído"
LangString T_FINISH_TEXT ${LANG_PORTUGUESEBR} "Teste de hardware by Paker foi instalado.$\r$\n$\r$\nO programa não envia nada do seu computador. O Windows pede consentimento de administrador ao iniciar – ele é necessário para ler o SMART e as temperaturas."
LangString T_RUN ${LANG_PORTUGUESEBR} "Executar Teste de hardware by Paker"
LangString M_X64 ${LANG_PORTUGUESEBR} "Este programa requer Windows 10 ou 11 de 64 bits."
LangString M_SHORTCUT ${LANG_PORTUGUESEBR} "Verifica o hardware antes da compra"
LangString M_WV2 ${LANG_PORTUGUESEBR} "Instalando o componente Microsoft WebView2 (necessário para exibir a janela do programa)…"
LangString T_WELCOME ${LANG_DUTCH} "Hardwaretest by Paker"
LangString T_WELCOME_TEXT ${LANG_DUTCH} "Hardwarecontrole vóór aankoop: volledige specificaties, schijfconditie en SMART, accu, usb-poorten en monitoren, RAM- en CPU-tests.$\r$\n$\r$\nKlik op Volgende om door te gaan."
LangString T_FINISH ${LANG_DUTCH} "Klaar"
LangString T_FINISH_TEXT ${LANG_DUTCH} "Hardwaretest by Paker is geïnstalleerd.$\r$\n$\r$\nHet programma verzendt niets van uw computer. Windows vraagt bij het starten om beheerderstoestemming – die is nodig om SMART en temperaturen te lezen."
LangString T_RUN ${LANG_DUTCH} "Hardwaretest by Paker starten"
LangString M_X64 ${LANG_DUTCH} "Dit programma vereist 64-bits Windows 10 of 11."
LangString M_SHORTCUT ${LANG_DUTCH} "Controleert hardware vóór aankoop"
LangString M_WV2 ${LANG_DUTCH} "Het onderdeel Microsoft WebView2 wordt geïnstalleerd (nodig om het programmavenster te tonen)…"
LangString T_WELCOME ${LANG_CZECH} "Test hardwaru by Paker"
LangString T_WELCOME_TEXT ${LANG_CZECH} "Kontrola hardwaru před koupí: úplná specifikace, stav disku a SMART, baterie, porty USB a monitory, testy RAM a CPU.$\r$\n$\r$\nPokračujte tlačítkem Další."
LangString T_FINISH ${LANG_CZECH} "Hotovo"
LangString T_FINISH_TEXT ${LANG_CZECH} "Test hardwaru by Paker je nainstalován.$\r$\n$\r$\nProgram z vašeho počítače nic neodesílá. Windows se při spuštění zeptá na souhlas správce – je potřeba ke čtení SMART a teplot."
LangString T_RUN ${LANG_CZECH} "Spustit Test hardwaru by Paker"
LangString M_X64 ${LANG_CZECH} "Tento program vyžaduje 64bitový Windows 10 nebo 11."
LangString M_SHORTCUT ${LANG_CZECH} "Prověří hardware před koupí"
LangString M_WV2 ${LANG_CZECH} "Instaluje se komponenta Microsoft WebView2 (potřebná k zobrazení okna programu)…"
LangString T_WELCOME ${LANG_SLOVAK} "Test hardvéru by Paker"
LangString T_WELCOME_TEXT ${LANG_SLOVAK} "Kontrola hardvéru pred kúpou: úplná špecifikácia, stav disku a SMART, batéria, porty USB a monitory, testy RAM a CPU.$\r$\n$\r$\nPokračujte tlačidlom Ďalej."
LangString T_FINISH ${LANG_SLOVAK} "Hotovo"
LangString T_FINISH_TEXT ${LANG_SLOVAK} "Test hardvéru by Paker je nainštalovaný.$\r$\n$\r$\nProgram z vášho počítača nič neodosiela. Windows sa pri spustení opýta na súhlas správcu – je potrebný na čítanie SMART a teplôt."
LangString T_RUN ${LANG_SLOVAK} "Spustiť Test hardvéru by Paker"
LangString M_X64 ${LANG_SLOVAK} "Tento program vyžaduje 64-bitový Windows 10 alebo 11."
LangString M_SHORTCUT ${LANG_SLOVAK} "Preverí hardvér pred kúpou"
LangString M_WV2 ${LANG_SLOVAK} "Inštaluje sa komponent Microsoft WebView2 (potrebný na zobrazenie okna programu)…"
LangString T_WELCOME ${LANG_UKRAINIAN} "Перевірка обладнання by Paker"
LangString T_WELCOME_TEXT ${LANG_UKRAINIAN} "Перевірка обладнання перед покупкою: повна специфікація, стан диска й SMART, батарея, USB-порти та монітори, тести ОЗП і процесора.$\r$\n$\r$\nНатисніть «Далі», щоб продовжити."
LangString T_FINISH ${LANG_UKRAINIAN} "Готово"
LangString T_FINISH_TEXT ${LANG_UKRAINIAN} "Перевірка обладнання by Paker встановлено.$\r$\n$\r$\nПрограма нічого не надсилає з вашого комп’ютера. Windows під час запуску запитує згоду адміністратора – вона потрібна, щоб зчитувати SMART і температури."
LangString T_RUN ${LANG_UKRAINIAN} "Запустити Перевірка обладнання by Paker"
LangString M_X64 ${LANG_UKRAINIAN} "Для програми потрібна 64-бітна Windows 10 або 11."
LangString M_SHORTCUT ${LANG_UKRAINIAN} "Перевірить обладнання перед покупкою"
LangString M_WV2 ${LANG_UKRAINIAN} "Встановлюється компонент Microsoft WebView2 (потрібен для показу вікна програми)…"
LangString T_WELCOME ${LANG_RUSSIAN} "Проверка оборудования by Paker"
LangString T_WELCOME_TEXT ${LANG_RUSSIAN} "Проверка железа перед покупкой: полная спецификация, состояние диска и SMART, батарея, USB-порты и мониторы, тесты ОЗУ и процессора.$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
LangString T_FINISH ${LANG_RUSSIAN} "Готово"
LangString T_FINISH_TEXT ${LANG_RUSSIAN} "Проверка оборудования by Paker установлен.$\r$\n$\r$\nПрограмма ничего не отправляет с вашего компьютера. При запуске Windows запрашивает согласие администратора – оно нужно, чтобы считывать SMART и температуры."
LangString T_RUN ${LANG_RUSSIAN} "Запустить Проверка оборудования by Paker"
LangString M_X64 ${LANG_RUSSIAN} "Для программы нужна 64-разрядная Windows 10 или 11."
LangString M_SHORTCUT ${LANG_RUSSIAN} "Проверит железо перед покупкой"
LangString M_WV2 ${LANG_RUSSIAN} "Устанавливается компонент Microsoft WebView2 (нужен для отображения окна программы)…"
LangString T_WELCOME ${LANG_TURKISH} "Donanım Testi by Paker"
LangString T_WELCOME_TEXT ${LANG_TURKISH} "Satın almadan önce donanım kontrolü: tam özellikler, disk sağlığı ve SMART, pil, USB portları ve monitörler, RAM ve CPU testleri.$\r$\n$\r$\nDevam etmek için İleri’ye tıklayın."
LangString T_FINISH ${LANG_TURKISH} "Bitti"
LangString T_FINISH_TEXT ${LANG_TURKISH} "Donanım Testi by Paker kuruldu.$\r$\n$\r$\nProgram bilgisayarınızdan hiçbir şey göndermez. Windows başlangıçta yönetici onayı ister – SMART verilerini ve sıcaklıkları okumak için gereklidir."
LangString T_RUN ${LANG_TURKISH} "Donanım Testi by Paker uygulamasını çalıştır"
LangString M_X64 ${LANG_TURKISH} "Bu program 64 bit Windows 10 veya 11 gerektirir."
LangString M_SHORTCUT ${LANG_TURKISH} "Satın almadan önce donanımı kontrol eder"
LangString M_WV2 ${LANG_TURKISH} "Microsoft WebView2 bileşeni kuruluyor (program penceresini göstermek için gerekli)…"
LangString T_WELCOME ${LANG_SIMPCHINESE} "硬件检测 by Paker"
LangString T_WELCOME_TEXT ${LANG_SIMPCHINESE} "购买前硬件检查:完整配置、磁盘健康和 SMART、电池、USB 端口和显示器、内存和 CPU 测试。$\r$\n$\r$\n点击“下一步”继续。"
LangString T_FINISH ${LANG_SIMPCHINESE} "完成"
LangString T_FINISH_TEXT ${LANG_SIMPCHINESE} "硬件检测 by Paker 已安装。$\r$\n$\r$\n本程序不会从您的电脑发送任何内容。Windows 启动时会请求管理员授权，读取SMART 和温度需要它。"
LangString T_RUN ${LANG_SIMPCHINESE} "运行 硬件检测 by Paker"
LangString M_X64 ${LANG_SIMPCHINESE} "本程序需要 64 位 Windows 10 或 11。"
LangString M_SHORTCUT ${LANG_SIMPCHINESE} "购买前检查硬件"
LangString M_WV2 ${LANG_SIMPCHINESE} "正在安装 Microsoft WebView2 组件（显示程序窗口所需）…"

; Program wymaga administratora, a instalator już go ma – uruchamiamy bez drugiego pytania o zgodę.
Function RunApp
  Exec '"$INSTDIR\${EXE}"'
FunctionEnd

Var FinImg
Function FinishImgShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fin.bmp" "welcome.bmp"
  ${NSD_SetStretchedImage} $mui.FinishPage.Image "$PLUGINSDIR\fin.bmp" $FinImg
FunctionEnd


; WebView2: jeśli go brakuje, pobieramy wyłącznie oficjalny instalator Microsoftu.
; Brak prawidłowego podpisu lub błąd instalacji zatrzymuje instalator przed zmianą programu.
Function EnsureWebView2
  InitPluginsDir
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    DetailPrint "$(M_WV2)"
    System::Call 'Kernel32::SetEnvironmentVariable(t "PAKER_WV2_BOOTSTRAP", t "$PLUGINSDIR\wv2.exe") i .r0'
    ${If} $0 != 1
      SetErrorLevel 3
      Quit
    ${EndIf}
    nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$ErrorActionPreference='Stop'; $$dst=$$env:PAKER_WV2_BOOTSTRAP; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing https://go.microsoft.com/fwlink/p/?LinkId=2124703 -OutFile $$dst; $$sig=Get-AuthenticodeSignature -LiteralPath $$dst; if ($$sig.Status -ne 'Valid' -or $$null -eq $$sig.SignerCertificate -or $$sig.SignerCertificate.Subject -notmatch '(^|,\s*)O=Microsoft Corporation(,|$$)') { throw 'Untrusted WebView2 bootstrapper' }; $$p=Start-Process -FilePath $$dst -ArgumentList '/silent','/install' -PassThru -Wait; if ($$p.ExitCode -notin @(0,3010)) { throw 'WebView2 installation failed' }"`
    Pop $0
    Pop $1
    Delete "$PLUGINSDIR\wv2.exe"
    ${If} $0 != "0"
      IfSilent +2
      MessageBox MB_ICONSTOP "WebView2 installation could not be verified. / Nie można zweryfikować instalacji WebView2."
      SetErrorLevel 3
      Quit
    ${EndIf}
    ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    ${If} $0 == ""
      ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    ${EndIf}
    ${If} $0 == ""
    ${OrIf} $0 == "0.0.0.0"
      IfSilent +2
      MessageBox MB_ICONSTOP "WebView2 runtime missing. / Brak składnika WebView2."
      SetErrorLevel 3
      Quit
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Program" SecMain
  SectionIn RO
  SetShellVarContext all
  ; Nie przerywaj diagnostyki ani operacji dyskowej.
  nsExec::ExecToStack '"$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${EXE}" /FO CSV /NH'
  Pop $0
  Pop $1
  ${StrStr} $2 $1 "${EXE}"
  ${If} $0 != "0"
  ${OrIf} $2 != ""
    IfSilent +2
    MessageBox MB_ICONSTOP "Close HardCheck before installing or uninstalling / Zamknij HardCheck przed instalacją lub odinstalowaniem."
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; folder instalacji zawsze kończy się na „HardCheck by Paker” – odinstalowanie usuwa tylko znane pliki
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "HardCheck by Paker"
    StrCpy $INSTDIR "$INSTDIR\HardCheck by Paker"
  ${EndIf}
  Call EnsureWebView2
  SetOutPath "$INSTDIR"
  ; stary interfejs usuwany, by nie zostały nieużywane pliki po aktualizacji
  Delete "$INSTDIR\Uninstall HardCheck by Paker.exe"
  Delete "$DESKTOP\HardCheck by Paker.lnk"
  File "/oname=${EXE}" "${SRCDIR}\hardcheck-app.exe"
  File "license.txt"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}" "" "$INSTDIR\${EXE}"
  ; skrót pod dawną nazwą albo w innym języku nie zostaje obok nowego
  Delete "$SMPROGRAMS\Test Sprzętu by Paker.lnk"
  Delete "$SMPROGRAMS\HardCheck by Paker.lnk"
  Delete "$SMPROGRAMS\Hardware-Test by Paker.lnk"
  Delete "$SMPROGRAMS\Test du matériel by Paker.lnk"
  Delete "$SMPROGRAMS\Prueba de hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Teste de hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Hardwaretest by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardwaru by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardvéru by Paker.lnk"
  Delete "$SMPROGRAMS\Перевірка обладнання by Paker.lnk"
  Delete "$SMPROGRAMS\Проверка оборудования by Paker.lnk"
  Delete "$SMPROGRAMS\Donanım Testi by Paker.lnk"
  Delete "$SMPROGRAMS\硬件检测 by Paker.lnk"
  CreateShortCut "$SMPROGRAMS\$(APPTITLE).lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "$(M_SHORTCUT)"

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "$(APPTITLE)"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "pakersoft.com"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegStr HKLM "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Odinstaluj.exe" /S'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" "$0"

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

; po cichej aktualizacji z programu (/S /RUN) – uruchom nową wersję
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RUN" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

Function .onInit
  Call LangParse
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "$(M_X64)"
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
  SetRegView 64
FunctionEnd

Section "Uninstall"
  SetShellVarContext all
  ; Nie przerywaj diagnostyki ani operacji dyskowej.
  nsExec::ExecToStack '"$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${EXE}" /FO CSV /NH'
  Pop $0
  Pop $1
  ${UnStrStr} $2 $1 "${EXE}"
  ${If} $0 != "0"
  ${OrIf} $2 != ""
    IfSilent +2
    MessageBox MB_ICONSTOP "Close HardCheck before installing or uninstalling / Zamknij HardCheck przed instalacją lub odinstalowaniem."
    SetErrorLevel 2
    Quit
  ${EndIf}
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}"
  DeleteRegKey HKLM "Software\Paker\HardCheck"
  !insertmacro PakerUsunSkroty "$INSTDIR\${EXE}" all
  Delete "$SMPROGRAMS\Test Sprzętu by Paker.lnk"
  Delete "$SMPROGRAMS\HardCheck by Paker.lnk"
  Delete "$SMPROGRAMS\Hardware-Test by Paker.lnk"
  Delete "$SMPROGRAMS\Test du matériel by Paker.lnk"
  Delete "$SMPROGRAMS\Prueba de hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Teste de hardware by Paker.lnk"
  Delete "$SMPROGRAMS\Hardwaretest by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardwaru by Paker.lnk"
  Delete "$SMPROGRAMS\Test hardvéru by Paker.lnk"
  Delete "$SMPROGRAMS\Перевірка обладнання by Paker.lnk"
  Delete "$SMPROGRAMS\Проверка оборудования by Paker.lnk"
  Delete "$SMPROGRAMS\Donanım Testi by Paker.lnk"
  Delete "$SMPROGRAMS\硬件检测 by Paker.lnk"
  Delete "$INSTDIR\${EXE}"
  Delete "$INSTDIR\license.txt"
  Delete "$INSTDIR\Odinstaluj.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNINSTKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
