; Instalator „HardCheck by Paker” – NSIS 3, kodowanie UTF-8
Unicode true
ManifestDPIAware true
!define APPNAME "HardCheck by Paker"
!define EXE "HardCheck.exe"
!ifndef VERSION
  !define VERSION "0.1.0"
!endif
!ifndef SRCDIR
  !define SRCDIR "..\target\release"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PakerHardCheck"

Name "${APPNAME}"
OutFile "HardCheck-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\HardCheck by Paker"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${APPNAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalator ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 jkusa87-art – licencja GPL v3"
VIAddVersionKey "CompanyName" "Paker"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"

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

!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "English"
!include "langpage.nsh"
!insertmacro MUI_RESERVEFILE_LANGDLL

LangString T_WELCOME ${LANG_POLISH} "HardCheck by Paker"
LangString T_WELCOME ${LANG_ENGLISH} "HardCheck by Paker"
LangString T_WELCOME_TEXT ${LANG_POLISH} "Darmowy program do sprawdzania sprzętu przed zakupem z rodziny Paker – bez reklam, bez konta i bez śledzenia.$\r$\n$\r$\nPełna specyfikacja, zdrowie dysków i SMART, bateria, porty USB i monitory, test RAM oraz obciążenie procesora.$\r$\n$\r$\nKliknij Dalej, aby kontynuować."
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "A free hardware checker for buying used from the Paker family – no ads, no account and no tracking.$\r$\n$\r$\nFull specification, drive health and SMART, battery, USB ports and monitors, RAM test and CPU load.$\r$\n$\r$\nClick Next to continue."
LangString T_FINISH ${LANG_POLISH} "Gotowe"
LangString T_FINISH ${LANG_ENGLISH} "Done"
LangString T_FINISH_TEXT ${LANG_POLISH} "HardCheck by Paker jest zainstalowany.$\r$\n$\r$\nProgram niczego nie wysyła z Twojego komputera. Przy uruchomieniu Windows zapyta o zgodę administratora – bez niej nie da się odczytać SMART i temperatur."
LangString T_FINISH_TEXT ${LANG_ENGLISH} "HardCheck by Paker is installed.$\r$\n$\r$\nThe program sends nothing from your computer. Windows asks for administrator consent at start – it is needed to read SMART and temperatures."
LangString T_RUN ${LANG_POLISH} "Uruchom HardCheck by Paker"
LangString T_RUN ${LANG_ENGLISH} "Run HardCheck by Paker"
LangString M_X64 ${LANG_POLISH} "Ten program wymaga 64-bitowego Windows 10 lub 11."
LangString M_X64 ${LANG_ENGLISH} "This program requires 64-bit Windows 10 or 11."
LangString M_SHORTCUT ${LANG_POLISH} "Sprawdzi sprzęt przed zakupem"
LangString M_SHORTCUT ${LANG_ENGLISH} "Checks hardware before you buy"
LangString M_WV2 ${LANG_POLISH} "Instaluję składnik Microsoft WebView2 (wymagany do wyświetlania okna programu)…"
LangString M_WV2 ${LANG_ENGLISH} "Installing the Microsoft WebView2 component (needed to show the program window)…"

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


; WebView2 jest w Windows 11 i w zaktualizowanym Windows 10; jeśli go brak – pobieramy i instalujemy po cichu.
Function EnsureWebView2
  InitPluginsDir
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    DetailPrint "$(M_WV2)"
    nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing https://go.microsoft.com/fwlink/p/?LinkId=2124703 -OutFile \"$PLUGINSDIR\wv2.exe\""'
    ${If} ${FileExists} "$PLUGINSDIR\wv2.exe"
      ExecWait '"$PLUGINSDIR\wv2.exe" /silent /install'
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Program" SecMain
  SectionIn RO
  SetShellVarContext all
  ; zamknij działającą wersję (aktualizacja)
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  Sleep 400
  ; folder instalacji zawsze kończy się na „HardCheck by Paker” – odinstalowanie nie usunie cudzych plików
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "HardCheck by Paker"
    StrCpy $INSTDIR "$INSTDIR\HardCheck by Paker"
  ${EndIf}
  SetOutPath "$INSTDIR"
  ; stary interfejs usuwany, by nie zostały nieużywane pliki po aktualizacji
  Delete "$INSTDIR\Uninstall HardCheck by Paker.exe"
  Delete "$DESKTOP\HardCheck by Paker.lnk"
  File "/oname=${EXE}" "${SRCDIR}\hardcheck-app.exe"
  File "license.txt"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"
  Call EnsureWebView2

  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}" "" "$INSTDIR\${EXE}"
  CreateShortCut "$SMPROGRAMS\HardCheck by Paker.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "$(M_SHORTCUT)"

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "Jacek Kusa"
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
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  Sleep 300
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}"
  DeleteRegKey HKLM "Software\Paker\HardCheck"
  Delete "$SMPROGRAMS\HardCheck by Paker.lnk"
  ${un.GetFileName} "$INSTDIR" $0
  ${If} $0 == "HardCheck by Paker"
    RMDir /r "$INSTDIR"
  ${Else}
    Delete "$INSTDIR\${EXE}"
    Delete "$INSTDIR\Odinstaluj.exe"
    RMDir "$INSTDIR"
  ${EndIf}
  DeleteRegKey HKLM "${UNINSTKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
