; BindMD: additions to the electron-builder NSIS installer (per user, no administrator rights).
; - a page of options after the folder: .md and .txt associations ("Open with"), the bindmd command in the PATH,
;   "Open with BindMD" in the right-click menu;
; - the choices are kept in HKCU\Software\BindMD\Installer and applied again by silent updates (electron-updater);
; - the uninstaller removes every entry, except during an update (the old uninstaller runs with --updated).
; - started by hand with BindMD already installed: a first page says it is an update, a repair (same version) or
;   an older version replacing a newer one; then the options page (folder and "for whom" are kept);
; - started by the app ("Restart now", --updated without /S): only the progress bar, then BindMD starts again.
; Windows does not let a program make itself the default one: the user chooses it once ("Always use this app").

!include WordFunc.nsh

!define BMD_KEY "Software\BindMD\Installer"
!define BMD_CLASSES "Software\Classes"

!ifndef BUILD_UNINSTALLER
; started by hand with BindMD already installed: its version, and update / repair / older ("" = new installation);
; bmdJump = 1 when the pages "for whom" and folder are skipped (an installation for the current user only)
Var bmdOld
Var bmdKind
Var bmdJump

LangString bmdFoundTitle 1033 "BindMD is already installed"
LangString bmdFoundTitle 1040 "BindMD è già installato"
LangString bmdUpdateSub 1033 "Update to version ${VERSION}."
LangString bmdUpdateSub 1040 "Aggiornamento alla versione ${VERSION}."
LangString bmdUpdateText 1033 "BindMD $bmdOld is installed in this folder:$\r$\n$INSTDIR$\r$\n$\r$\nIt will be updated to version ${VERSION}. Your settings and the choices on the next page are kept."
LangString bmdUpdateText 1040 "BindMD $bmdOld è installato in questa cartella:$\r$\n$INSTDIR$\r$\n$\r$\nVerrà aggiornato alla versione ${VERSION}. Le impostazioni e le scelte della prossima pagina restano."
LangString bmdRepairSub 1033 "Repair: version ${VERSION} is installed again."
LangString bmdRepairSub 1040 "Riparazione: la versione ${VERSION} viene installata di nuovo."
LangString bmdRepairText 1033 "BindMD ${VERSION}, the same version as this installer, is already installed in this folder:$\r$\n$INSTDIR$\r$\n$\r$\nContinuing repairs it by installing its files again. Your settings and the choices on the next page are kept."
LangString bmdRepairText 1040 "BindMD ${VERSION}, la stessa versione di questo programma di installazione, è già installato in questa cartella:$\r$\n$INSTDIR$\r$\n$\r$\nContinuando viene riparato, installando di nuovo i suoi file. Le impostazioni e le scelte della prossima pagina restano."
LangString bmdOlderSub 1033 "A newer version is installed."
LangString bmdOlderSub 1040 "È installata una versione più recente."
LangString bmdOlderText 1033 "BindMD $bmdOld, newer than this installer, is installed in this folder:$\r$\n$INSTDIR$\r$\n$\r$\nContinuing replaces it with the older version ${VERSION}. Your settings are kept, but options added in later versions may be lost. To keep the newer version, choose Cancel."
LangString bmdOlderText 1040 "BindMD $bmdOld, più recente di questo programma di installazione, è installato in questa cartella:$\r$\n$INSTDIR$\r$\n$\r$\nContinuando viene sostituito con la versione ${VERSION}, più vecchia. Le impostazioni restano, ma quelle aggiunte nelle versioni successive possono andare perse. Per tenere la versione più recente scegli Annulla."
LangString bmdUpdateBtn 1033 "&Update"
LangString bmdUpdateBtn 1040 "&Aggiorna"
LangString bmdRepairBtn 1033 "&Repair"
LangString bmdRepairBtn 1040 "&Ripara"
LangString bmdOlderBtn 1033 "&Install anyway"
LangString bmdOlderBtn 1040 "&Installa comunque"
!endif

!ifdef BUILD_UNINSTALLER
; first page of the uninstaller: the preferences (%APPDATA%\BindMD) are deleted only if the box is ticked
Var bmdDelData
Var bmdBoxData

LangString bmdUnTitle 1033 "Uninstall BindMD"
LangString bmdUnTitle 1040 "Disinstallazione di BindMD"
LangString bmdUnSub 1033 "Remove BindMD from this computer."
LangString bmdUnSub 1040 "Rimuovi BindMD da questo computer."
LangString bmdUnText 1033 "BindMD will be removed from this folder:$\r$\n$INSTDIR$\r$\n$\r$\nThe $\"Open with$\" entries, the right-click menu and the bindmd command in the PATH are removed too. Your documents and projects are not touched."
LangString bmdUnText 1040 "BindMD verrà rimosso da questa cartella:$\r$\n$INSTDIR$\r$\n$\r$\nVengono tolte anche le voci di $\"Apri con$\", il menu del tasto destro e il comando bindmd dal PATH. I documenti e i progetti non vengono toccati."
LangString bmdUnData 1033 "Also delete the BindMD preferences (settings, recent files, rules)"
LangString bmdUnData 1040 "Elimina anche le preferenze di BindMD (impostazioni, file recenti, regole)"
LangString bmdUnDataNote 1033 "They are in $APPDATA\BindMD. Keep them to find them again if you install BindMD later."
LangString bmdUnDataNote 1040 "Si trovano in $APPDATA\BindMD. Lasciale per ritrovarle se reinstalli BindMD."
!endif

LangString bmdPageTitle 1033 "Integration with Windows"
LangString bmdPageTitle 1040 "Integrazione con Windows"
LangString bmdPageSub 1033 "Choose how BindMD works with files and folders."
LangString bmdPageSub 1040 "Scegli come BindMD lavora con file e cartelle."
LangString bmdGroupAssoc 1033 "Associations and menus"
LangString bmdGroupAssoc 1040 "Associazioni e menu"
LangString bmdGroupCli 1033 "Command line"
LangString bmdGroupCli 1040 "Riga di comando"
LangString bmdMd 1033 "Register BindMD in the $\"Open with$\" menu for Markdown files (.md)"
LangString bmdMd 1040 "Registra BindMD nel menu $\"Apri con$\" per i file Markdown (.md)"
LangString bmdTxt 1033 "Register BindMD in the $\"Open with$\" menu for text files (.txt)"
LangString bmdTxt 1040 "Registra BindMD nel menu $\"Apri con$\" per i file di testo (.txt)"
LangString bmdCtx 1033 "Add $\"Open with BindMD$\" to the context menu of files (.md, .txt) and folders"
LangString bmdCtx 1040 "Aggiungi $\"Apri con BindMD$\" al menu contestuale di file (.md, .txt) e cartelle"
LangString bmdPath 1033 "Add BindMD to the PATH (for use from the terminal)"
LangString bmdPath 1040 "Aggiungi BindMD al PATH (per l'uso da terminale)"
LangString bmdNote 1033 "To make BindMD the default app, right-click a .md or .txt file, choose $\"Open with$\" > $\"BindMD$\" and select $\"Always$\"."
LangString bmdNote 1040 "Per impostare BindMD come app predefinita, fai clic destro su un file .md o .txt, scegli $\"Apri con...$\" > $\"BindMD$\" e seleziona $\"Sempre$\"."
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
  Var bmdBold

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

    ; Started by hand with BindMD already installed ($INSTDIR is already its folder, from initMultiUser):
    ; compare its version with this one. Not for the updates started by the app (--updated), which ask nothing.
    StrCpy $bmdKind ""
    StrCpy $bmdJump "0"
    ${ifNot} ${isUpdated}
      ReadRegStr $bmdOld HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      ${if} $bmdOld == ""
        ReadRegStr $bmdOld HKLM "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      ${endIf}
      ${if} $bmdOld != ""
      ${andIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ; 0 = same version, 1 = the installed one is newer, 2 = this one is newer
        ${VersionCompare} $bmdOld "${VERSION}" $R0
        ${if} $R0 == "0"
          StrCpy $bmdKind "repair"
        ${elseIf} $R0 == "1"
          StrCpy $bmdKind "older"
        ${else}
          StrCpy $bmdKind "update"
        ${endIf}
        ${if} $hasPerUserInstallation == "1"
        ${andIf} $hasPerMachineInstallation == "0"
          StrCpy $bmdJump "1"
        ${endIf}
      ${endIf}
    ${endIf}
  !macroend

  ; "For whom" page: not asked again when BindMD is already installed for the current user only
  ; (a manual update or repair, and the updates started by the app without /S)
  !macro customInstallMode
    ${if} $hasPerUserInstallation == "1"
    ${andIf} $hasPerMachineInstallation == "0"
      StrCpy $isForceCurrentInstall "1"
    ${endIf}
  !macroend

  ; First page, only when BindMD is already installed and the installer was started by hand
  !macro customWelcomePage
    Page custom bmdFoundShow bmdFoundLeave

    Function bmdFoundShow
      ${if} $bmdKind == ""
        Abort
      ${endIf}
      ${if} $bmdKind == "update"
        !insertmacro MUI_HEADER_TEXT "$(bmdFoundTitle)" "$(bmdUpdateSub)"
        StrCpy $1 "$(bmdUpdateText)"
      ${elseIf} $bmdKind == "repair"
        !insertmacro MUI_HEADER_TEXT "$(bmdFoundTitle)" "$(bmdRepairSub)"
        StrCpy $1 "$(bmdRepairText)"
      ${else}
        !insertmacro MUI_HEADER_TEXT "$(bmdFoundTitle)" "$(bmdOlderSub)"
        StrCpy $1 "$(bmdOlderText)"
      ${endIf}
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 100% "$1"
      Pop $0
      nsDialogs::Show
    FunctionEnd

    ; Straight to the options page: folder and "for whom" stay those of the installation. The jump counts
    ; the pages in between ("for whom", folder): to change if a page is added before the options.
    Function bmdFoundLeave
      ${if} $bmdJump == "1"
        SendMessage $HWNDPARENT 0x408 3 0
        Abort
      ${endIf}
    FunctionEnd
  !macroend

  ; Last page: for an update started by the app, BindMD starts again and the installer closes without
  ; stopping here (the electron-builder page starts it only after "Finish"); otherwise the usual page.
  !macro customFinishPage
    Function bmdStartApp
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
    FunctionEnd

    Function bmdFinishPre
      ${if} ${isUpdated}
        ${if} ${isForceRun}
          HideWindow
          ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"
        ${endIf}
        Abort
      ${endIf}
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "bmdStartApp"
    !define MUI_PAGE_CUSTOMFUNCTION_PRE bmdFinishPre
    !insertmacro MUI_PAGE_FINISH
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
      ; small bold titles over the two groups
      CreateFont $bmdBold "$(^Font)" "$(^FontSize)" 700
      ${NSD_CreateLabel} 0 0u 100% 10u "$(bmdGroupAssoc)"
      Pop $0
      SendMessage $0 ${WM_SETFONT} $bmdBold 0
      ${NSD_CreateCheckbox} 8u 12u -8u 12u "$(bmdMd)"
      Pop $bmdBoxMd
      ${NSD_CreateCheckbox} 8u 26u -8u 12u "$(bmdTxt)"
      Pop $bmdBoxTxt
      ${NSD_CreateCheckbox} 8u 40u -8u 12u "$(bmdCtx)"
      Pop $bmdBoxCtx
      ${NSD_CreateLabel} 0 62u 100% 10u "$(bmdGroupCli)"
      Pop $0
      SendMessage $0 ${WM_SETFONT} $bmdBold 0
      ${NSD_CreateCheckbox} 8u 74u -8u 12u "$(bmdPath)"
      Pop $bmdBoxPath
      ${NSD_CreateLabel} 0 112u 100% 24u "$(bmdNote)"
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
      ; BindMD already installed: the button says what happens; no Back after the jump from the first page
      ; (it would lead to the skipped folder page)
      GetDlgItem $0 $HWNDPARENT 1
      ${if} $bmdKind == "update"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(bmdUpdateBtn)"
      ${elseIf} $bmdKind == "repair"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(bmdRepairBtn)"
      ${elseIf} $bmdKind == "older"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(bmdOlderBtn)"
      ${endIf}
      ${if} $bmdJump == "1"
        GetDlgItem $0 $HWNDPARENT 3
        EnableWindow $0 0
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

!ifdef BUILD_UNINSTALLER
  ; In place of the welcome page: what is removed, the box for the preferences (not ticked) and "Uninstall".
  ; Not shown in a silent uninstallation (/S, and the old uninstaller during an update): preferences stay.
  !macro customUnWelcomePage
    UninstPage custom un.bmdUnShow un.bmdUnLeave

    Function un.bmdUnShow
      !insertmacro MUI_HEADER_TEXT "$(bmdUnTitle)" "$(bmdUnSub)"
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 60u "$(bmdUnText)"
      Pop $0
      ${NSD_CreateCheckbox} 0 70u 100% 12u "$(bmdUnData)"
      Pop $bmdBoxData
      ${NSD_CreateLabel} 12u 84u -12u 20u "$(bmdUnDataNote)"
      Pop $0
      ${if} $bmdDelData == "1"
        ${NSD_Check} $bmdBoxData
      ${endIf}
      ; the next page ("for whom") is skipped: this one starts the uninstallation
      GetDlgItem $0 $HWNDPARENT 1
      SendMessage $0 ${WM_SETTEXT} 0 "STR:$(^UninstallBtn)"
      nsDialogs::Show
    FunctionEnd

    Function un.bmdUnLeave
      ${NSD_GetState} $bmdBoxData $bmdDelData
    FunctionEnd
  !macroend
!endif

; Real uninstallation only: an update keeps the entries (the new version writes them again)
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro bmdRemoveEntries
    !insertmacro bmdPath `-Remove "$INSTDIR\bin"`
    DeleteRegKey HKCU "Software\BindMD"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
    ; the user's folders (Electron data is always per user)
    SetShellVarContext current
    ; downloads of electron-updater (named after the package, @bindmd/app): never user data
    RMDir /r "$LOCALAPPDATA\@bindmdapp-updater"
    ; preferences and browser data of the app (userData = %APPDATA%\BindMD), only if the box was ticked
    ${if} $bmdDelData == "1"
      RMDir /r "$APPDATA\BindMD"
    ${endIf}
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endIf}
  ${endIf}
!macroend
