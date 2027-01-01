; RJSP BIR - Custom NSIS Upgrade Data Preservation Hook
; Preserves legacy <install-dir>\data\ SQLite database, attachments, and settings
; whenever a new version is installed on top of an older version.

!ifndef BUILD_UNINSTALLER
  !macro _RjspCheckAndBackup SOURCE_DIR
    ${If} "${SOURCE_DIR}" != ""
    ${AndIf} ${FileExists} "${SOURCE_DIR}\data\rjsp-bir.sqlite"
    ${AndIf} "$R8" != "1"
      CreateDirectory "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      Delete "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite"
      Delete "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-wal"
      Delete "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-shm"
      CopyFiles /SILENT /FILESONLY "${SOURCE_DIR}\data\rjsp-bir.sqlite" "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      ${If} ${FileExists} "${SOURCE_DIR}\data\rjsp-bir.sqlite-wal"
        CopyFiles /SILENT /FILESONLY "${SOURCE_DIR}\data\rjsp-bir.sqlite-wal" "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      ${EndIf}
      ${If} ${FileExists} "${SOURCE_DIR}\data\rjsp-bir.sqlite-shm"
        CopyFiles /SILENT /FILESONLY "${SOURCE_DIR}\data\rjsp-bir.sqlite-shm" "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      ${EndIf}
      ${If} ${FileExists} "${SOURCE_DIR}\data\window-state.json"
        CopyFiles /SILENT /FILESONLY "${SOURCE_DIR}\data\window-state.json" "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      ${EndIf}
      ${If} ${FileExists} "${SOURCE_DIR}\data\desktop-settings.json"
        CopyFiles /SILENT /FILESONLY "${SOURCE_DIR}\data\desktop-settings.json" "$LOCALAPPDATA\RJSP BIR\upgrade-backup"
      ${EndIf}
      ${If} ${FileExists} "${SOURCE_DIR}\data\attachments\*.*"
        CreateDirectory "$LOCALAPPDATA\RJSP BIR\upgrade-backup\attachments"
        CopyFiles /SILENT "${SOURCE_DIR}\data\attachments\*.*" "$LOCALAPPDATA\RJSP BIR\upgrade-backup\attachments"
      ${EndIf}
      StrCpy $R8 "1"
    ${EndIf}
  !macroend

  !macro customInit
    Push $R8
    Push $0
    StrCpy $R8 "0"

    ; 1) Current resolved install directory
    !insertmacro _RjspCheckAndBackup "$INSTDIR"

    ; 2) Existing per-user installation path from registry (if different)
    ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" "InstallLocation"
    !insertmacro _RjspCheckAndBackup "$0"

    ; 3) Existing per-machine installation path from registry (if different)
    ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" "InstallLocation"
    !insertmacro _RjspCheckAndBackup "$0"

    Pop $0
    Pop $R8
  !macroend

  !macro customInstall
    ; Restore legacy <install-dir>\data\ if the previous uninstaller removed it during upgrade.
    ; On launch, the app migrates this database permanently into %APPDATA%\RJSP BIR\data\.
    ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite"
    ${AndIfNot} ${FileExists} "$INSTDIR\data\rjsp-bir.sqlite"
      CreateDirectory "$INSTDIR\data"
      Delete "$INSTDIR\data\rjsp-bir.sqlite-wal"
      Delete "$INSTDIR\data\rjsp-bir.sqlite-shm"
      CopyFiles /SILENT /FILESONLY "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite" "$INSTDIR\data"
      ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-wal"
        CopyFiles /SILENT /FILESONLY "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-wal" "$INSTDIR\data"
      ${EndIf}
      ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-shm"
        CopyFiles /SILENT /FILESONLY "$LOCALAPPDATA\RJSP BIR\upgrade-backup\rjsp-bir.sqlite-shm" "$INSTDIR\data"
      ${EndIf}
      ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\window-state.json"
      ${AndIfNot} ${FileExists} "$INSTDIR\data\window-state.json"
        CopyFiles /SILENT /FILESONLY "$LOCALAPPDATA\RJSP BIR\upgrade-backup\window-state.json" "$INSTDIR\data"
      ${EndIf}
      ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\desktop-settings.json"
      ${AndIfNot} ${FileExists} "$INSTDIR\data\desktop-settings.json"
        CopyFiles /SILENT /FILESONLY "$LOCALAPPDATA\RJSP BIR\upgrade-backup\desktop-settings.json" "$INSTDIR\data"
      ${EndIf}
      ${If} ${FileExists} "$LOCALAPPDATA\RJSP BIR\upgrade-backup\attachments\*.*"
        CreateDirectory "$INSTDIR\data\attachments"
        CopyFiles /SILENT "$LOCALAPPDATA\RJSP BIR\upgrade-backup\attachments\*.*" "$INSTDIR\data\attachments"
      ${EndIf}
    ${EndIf}
  !macroend
!endif
