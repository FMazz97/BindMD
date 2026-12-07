; BindMD: additions to the electron-builder NSIS installer (per user, no administrator rights).
; - a page of options after the folder: .md and .txt associations ("Open with"), the bindmd command in the PATH,
;   "Open with BindMD" in the right-click menu;
; - the choices are kept in HKCU\Software\BindMD\Installer and applied again by silent updates (electron-updater);
; - the uninstaller removes every entry, except during an update (the old uninstaller runs with --updated).
; Windows does not let a program make itself the default one: the user chooses it once ("Always use this app").

!define BMD_KEY "Software\BindMD\Installer"
!define BMD_CLASSES "Software\Classes"

LangString bmdPageTitle 1033 "Integration with Windows"
LangString bmdPageTitle 1040 "Integrazione con Windows"
LangString bmdPageSub 1033 "Choose how BindMD works with files and folders."
LangString bmdPageSub 1040 "Scegli come BindMD lavora con file e cartelle."
LangString bmdMd 1033 "Offer BindMD for Markdown files (.md) in $\"Open with$\""
LangString bmdMd 1040 "Proponi BindMD per i file Markdown (.md) in $\"Apri con$\""
LangString bmdTxt 1033 "Offer BindMD for text files (.txt) in $\"Open with$\""
LangString bmdTxt 1040 "Proponi BindMD per i file di testo (.txt) in $\"Apri con$\""
LangString bmdPath 1033 "Add the bindmd command to the PATH (bindmd <folder>, bindmd --export <folder>)"
LangString bmdPath 1040 "Aggiungi il comando bindmd al PATH (bindmd <cartella>, bindmd --export <cartella>)"
LangString bmdCtx 1033 "Add $\"Open with BindMD$\" to the right-click menu of folders and of .md and .txt files"
LangString bmdCtx 1040 "Aggiungi $\"Apri con BindMD$\" al menu del tasto destro di cartelle e file .md e .txt"
LangString bmdNote 1033 "To make BindMD the default app, choose it once with $\"Open with$\" > $\"Always use this app$\"."
LangString bmdNote 1040 "Per rendere BindMD l'app predefinita, sceglila una volta da $\"Apri con$\" > $\"Usa sempre questa app$\"."
LangString bmdOpenWith 1033 "Open with BindMD"
LangString bmdOpenWith 1040 "Apri con BindMD"
LangString bmdMdType 1033 "Markdown document"
LangString bmdMdType 1040 "Documento Markdown"
LangString bmdTxtType 1033 "Text document"
LangString bmdTxtType 1040 "Documento di testo"

; Removes everything written by bmdApply; $R9 = an earlier installation folder (its bin in the PATH), may be empty
!macro bmdRemoveEntries
  DeleteRegValue HKCU "${BMD_CLASSES}\.md\OpenWithProgids" "BindMD.md"
  DeleteRegValue HKCU "${BMD_CLASSES}\.markdown\OpenWithProgids" "BindMD.md"
  DeleteRegValue HKCU "${BMD_CLASSES}\.txt\OpenWithProgids" "BindMD.txt"
  DeleteRegKey HKCU "${BMD_CLASSES}\BindMD.md"
  DeleteRegKey HKCU "${BMD_CLASSES}\BindMD.txt"
  DeleteRegKey HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "BindMD"
  DeleteRegKey HKCU "Software\BindMD\Capabilities"
  DeleteRegKey HKCU "${BMD_CLASSES}\Directory\shell\BindMD"
  DeleteRegKey HKCU "${BMD_CLASSES}\Directory\Background\shell\BindMD"
  DeleteRegKey HKCU "${BMD_CLASSES}\SystemFileAssociations\.md\shell\BindMD"
  DeleteRegKey HKCU "${BMD_CLASSES}\SystemFileAssociations\.markdown\shell\BindMD"
  DeleteRegKey HKCU "${BMD_CLASSES}\SystemFileAssociations\.txt\shell\BindMD"
!macroend

!macro bmdPath ARGS
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\installer\path.ps1" ${ARGS}`
  Pop $0
  ; tell open programs (Explorer, new terminals) that the environment changed
  SendMessage 0xFFFF 0x001A 0 "STR:Environment" /TIMEOUT=5000
!macroend

; ProgID for one extension: "Open with" entry with the BindMD icon
!macro bmdProgId PROGID TYPENAME
  WriteRegStr HKCU "${BMD_CLASSES}\${PROGID}" "" "${TYPENAME}"
  WriteRegStr HKCU "${BMD_CLASSES}\${PROGID}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "${BMD_CLASSES}\${PROGID}\shell\open\command" "" `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
!macroend

; Right-click menu entry; ARG is %1 (the item clicked) or %V (the folder whose background was clicked)
!macro bmdMenu KEY ARG
  WriteRegStr HKCU "${BMD_CLASSES}\${KEY}\shell\BindMD" "" "$(bmdOpenWith)"
  WriteRegStr HKCU "${BMD_CLASSES}\${KEY}\shell\BindMD" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "${BMD_CLASSES}\${KEY}\shell\BindMD\command" "" `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "${ARG}"`
!macroend

!ifndef BUILD_UNINSTALLER
  Var bmdOptMd
  Var bmdOptTxt
  Var bmdOptPath
  Var bmdOptCtx
  Var bmdBoxMd
  Var bmdBoxTxt
  Var bmdBoxPath
  Var bmdBoxCtx

  ; Choices of the last installation, or the defaults (.md yes, .txt no, PATH yes, menu yes)
  !macro customInit
    ReadRegStr $bmdOptMd HKCU "${BMD_KEY}" "AssociateMd"
    ReadRegStr $bmdOptTxt HKCU "${BMD_KEY}" "AssociateTxt"
    ReadRegStr $bmdOptPath HKCU "${BMD_KEY}" "AddToPath"
    ReadRegStr $bmdOptCtx HKCU "${BMD_KEY}" "ContextMenu"
    ${if} $bmdOptMd == ""
      StrCpy $bmdOptMd "1"
    ${endIf}
    ${if} $bmdOptTxt == ""
      StrCpy $bmdOptTxt "0"
    ${endIf}
    ${if} $bmdOptPath == ""
      StrCpy $bmdOptPath "1"
    ${endIf}
    ${if} $bmdOptCtx == ""
      StrCpy $bmdOptCtx "1"
    ${endIf}
  !macroend

  !macro customPageAfterChangeDir
    Page custom bmdOptionsShow bmdOptionsLeave

    Function bmdOptionsShow
      ${if} ${isUpdated}
        Abort
      ${endIf}
      !insertmacro MUI_HEADER_TEXT "$(bmdPageTitle)" "$(bmdPageSub)"
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateCheckbox} 0 0u 100% 14u "$(bmdMd)"
      Pop $bmdBoxMd
      ${NSD_CreateCheckbox} 0 18u 100% 14u "$(bmdTxt)"
      Pop $bmdBoxTxt
      ${NSD_CreateCheckbox} 0 36u 100% 14u "$(bmdPath)"
      Pop $bmdBoxPath
      ${NSD_CreateCheckbox} 0 54u 100% 22u "$(bmdCtx)"
      Pop $bmdBoxCtx
      ${NSD_CreateLabel} 0 90u 100% 24u "$(bmdNote)"
      Pop $0
      ${if} $bmdOptMd == "1"
        ${NSD_Check} $bmdBoxMd
      ${endIf}
      ${if} $bmdOptTxt == "1"
        ${NSD_Check} $bmdBoxTxt
      ${endIf}
      ${if} $bmdOptPath == "1"
        ${NSD_Check} $bmdBoxPath
      ${endIf}
      ${if} $bmdOptCtx == "1"
        ${NSD_Check} $bmdBoxCtx
      ${endIf}
      nsDialogs::Show
    FunctionEnd

    Function bmdOptionsLeave
      ${NSD_GetState} $bmdBoxMd $bmdOptMd
      ${NSD_GetState} $bmdBoxTxt $bmdOptTxt
      ${NSD_GetState} $bmdBoxPath $bmdOptPath
      ${NSD_GetState} $bmdBoxCtx $bmdOptCtx
    FunctionEnd
  !macroend

  ; After the files are in place: clear the entries of the earlier installation, write the chosen ones
  !macro customInstall
    ReadRegStr $R9 HKCU "${BMD_KEY}" "InstallDir"
    !insertmacro bmdRemoveEntries

    ; "Open with" and the Default apps page of Windows know BindMD in any case; the extensions only if chosen
    WriteRegStr HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}" "FriendlyAppName" "BindMD"
    WriteRegStr HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}\shell\open\command" "" `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
    WriteRegStr HKCU "Software\BindMD\Capabilities" "ApplicationName" "BindMD"
    WriteRegStr HKCU "Software\BindMD\Capabilities" "ApplicationDescription" "${APP_DESCRIPTION}"
    WriteRegStr HKCU "Software\RegisteredApplications" "BindMD" "Software\BindMD\Capabilities"
    ${if} $bmdOptMd == "1"
      !insertmacro bmdProgId "BindMD.md" "$(bmdMdType)"
      WriteRegStr HKCU "${BMD_CLASSES}\.md\OpenWithProgids" "BindMD.md" ""
      WriteRegStr HKCU "${BMD_CLASSES}\.markdown\OpenWithProgids" "BindMD.md" ""
      WriteRegStr HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".md" ""
      WriteRegStr HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".markdown" ""
      WriteRegStr HKCU "Software\BindMD\Capabilities\FileAssociations" ".md" "BindMD.md"
      WriteRegStr HKCU "Software\BindMD\Capabilities\FileAssociations" ".markdown" "BindMD.md"
    ${endIf}
    ${if} $bmdOptTxt == "1"
      !insertmacro bmdProgId "BindMD.txt" "$(bmdTxtType)"
      WriteRegStr HKCU "${BMD_CLASSES}\.txt\OpenWithProgids" "BindMD.txt" ""
      WriteRegStr HKCU "${BMD_CLASSES}\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".txt" ""
      WriteRegStr HKCU "Software\BindMD\Capabilities\FileAssociations" ".txt" "BindMD.txt"
    ${endIf}
    ${if} $bmdOptCtx == "1"
      !insertmacro bmdMenu "Directory" "%1"
      !insertmacro bmdMenu "Directory\Background" "%V"
      !insertmacro bmdMenu "SystemFileAssociations\.md" "%1"
      !insertmacro bmdMenu "SystemFileAssociations\.markdown" "%1"
      !insertmacro bmdMenu "SystemFileAssociations\.txt" "%1"
    ${endIf}
    ${if} $bmdOptPath == "1"
      ${if} $R9 != ""
        !insertmacro bmdPath `-Add "$INSTDIR\bin" -Remove "$R9\bin"`
      ${else}
        !insertmacro bmdPath `-Add "$INSTDIR\bin"`
      ${endIf}
    ${else}
      !insertmacro bmdPath `-Remove "$INSTDIR\bin"`
      ${if} $R9 != ""
        !insertmacro bmdPath `-Remove "$R9\bin"`
      ${endIf}
    ${endIf}

    WriteRegStr HKCU "${BMD_KEY}" "AssociateMd" $bmdOptMd
    WriteRegStr HKCU "${BMD_KEY}" "AssociateTxt" $bmdOptTxt
    WriteRegStr HKCU "${BMD_KEY}" "AddToPath" $bmdOptPath
    WriteRegStr HKCU "${BMD_KEY}" "ContextMenu" $bmdOptCtx
    WriteRegStr HKCU "${BMD_KEY}" "InstallDir" $INSTDIR
    ; Explorer reads the associations again
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  !macroend
!endif

; Real uninstallation only: an update keeps the entries (the new version writes them again)
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro bmdRemoveEntries
    !insertmacro bmdPath `-Remove "$INSTDIR\bin"`
    DeleteRegKey HKCU "Software\BindMD"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ${endIf}
!macroend
