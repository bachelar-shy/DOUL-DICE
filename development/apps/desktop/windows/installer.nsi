Unicode true
!include "x64.nsh"
!include "FileFunc.nsh"
!include "WordFunc.nsh"
Name "DICE"
Icon "${DICE_ICON_PATH}"
UninstallIcon "${DICE_ICON_PATH}"
OutFile "${INSTALLER_PATH}"
InstallDir "$LOCALAPPDATA\Programs\DOUL\DICE"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show
SetCompressor /SOLID lzma
VIProductVersion "${DICE_VERSION}.0"
VIFileVersion "${DICE_VERSION}.0"
VIAddVersionKey "ProductName" "DICE"
VIAddVersionKey "FileDescription" "DICE desktop installer"
VIAddVersionKey "CompanyName" "DOUL"
VIAddVersionKey "LegalCopyright" "DOUL"
VIAddVersionKey "FileVersion" "${DICE_VERSION}"

!define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE"
Var InstallLock
Var Stage
Var Previous
Var UpdateMode
Var InstalledVersion

!macro LockInstall un
Function ${un}AcquireInstallLock
    CreateDirectory "$LOCALAPPDATA\Programs\DOUL"
    StrCpy $1 0
retry:
    ; The running app holds the same exclusive file handle until its message loop has exited.
    System::Call 'kernel32::CreateFileW(w "$INSTDIR.lock", i 0xC0000000, i 0, p 0, i 4, i 0x80, p 0) p .r0'
    StrCpy $InstallLock $0
    StrCmp $0 -1 0 locked
    StrCmp $UpdateMode 1 0 busy
    IntOp $1 $1 + 1
    IntCmp $1 40 busy 0 busy
    Sleep 250
    Goto retry
busy:
    SetErrorLevel 2
    MessageBox MB_OK|MB_ICONEXCLAMATION "Close DICE and any other DICE setup windows before continuing." /SD IDOK
    Abort
locked:
FunctionEnd
!macroend
!insertmacro LockInstall ""
!insertmacro LockInstall "un."

!macro CheckDirectories un
Function ${un}CheckInstallDirectories
    Push "$INSTDIR"
    Call ${un}CheckDirectory
    Push "$INSTDIR.stage"
    Call ${un}CheckDirectory
    Push "$INSTDIR.previous"
    Call ${un}CheckDirectory
FunctionEnd

Function ${un}CheckDirectory
    Pop $0
    System::Call 'kernel32::GetFileAttributesW(w r0) i .r1'
    StrCmp $1 -1 done
    IntOp $1 $1 & 0x400
    StrCmp $1 0 done
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "DICE setup requires ordinary application folders." /SD IDOK
    Abort
done:
FunctionEnd
!macroend
!insertmacro CheckDirectories ""
!insertmacro CheckDirectories "un."

Function .onInit
    ; Only the fixed, per-user application directory is managed by setup.
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\DOUL\DICE"
    ${IfNot} ${IsNativeAMD64}
        SetErrorLevel 1
        MessageBox MB_OK|MB_ICONSTOP "DICE requires 64-bit Windows." /SD IDOK
        Abort
    ${EndIf}
    ${GetParameters} $0
    ClearErrors
    ${GetOptions} $0 "/DICEUPDATE" $1
    ${IfNot} ${Errors}
        StrCpy $UpdateMode 1
    ${EndIf}
    Call AcquireInstallLock
    Call CheckInstallDirectories
    StrCpy $Stage "$INSTDIR.stage"
    StrCpy $Previous "$INSTDIR.previous"
FunctionEnd

Section "DICE"
    ; Recover the old program if Windows or setup stopped between the two renames.
    IfFileExists "$INSTDIR\Dice.exe" checkVersion
    IfFileExists "$Previous\Dice.exe" 0 prepare
    ClearErrors
    Rename "$Previous" "$INSTDIR"
    IfErrors failed
checkVersion:
    ; Reject downgrades from the installed binary's file version before extraction.
    ; Never rely on the registry alone; staged Dice.exe --verify-install still runs later.
    IfFileExists "$INSTDIR\Dice.exe" 0 prepare
    ClearErrors
    GetDLLVersion "$INSTDIR\Dice.exe" $0 $1
    IfErrors prepare
    IntOp $2 $0 >> 16
    IntOp $2 $2 & 0x0000FFFF
    IntOp $3 $0 & 0x0000FFFF
    IntOp $4 $1 >> 16
    IntOp $4 $4 & 0x0000FFFF
    ${VersionCompare} "$2.$3.$4" "${DICE_VERSION}" $5
    StrCmp $5 1 failed
prepare:
    SetOutPath "$LOCALAPPDATA\Programs\DOUL"
    ClearErrors
    RMDir /r "$Stage"
    IfFileExists "$Stage\." failed
    ClearErrors
    SetOutPath "$Stage"
    IfErrors failed
    File /r "${PUBLISH_DIR}/*"
    IfErrors failed
    WriteUninstaller "$Stage\Uninstall.exe"
    IfErrors failed
    ExecWait '"$Stage\Dice.exe" --verify-install "${DICE_VERSION}" "$INSTDIR\Dice.exe"' $0
    IfErrors failed
    StrCmp $0 0 0 failed

    SetOutPath "$LOCALAPPDATA\Programs\DOUL"
    IfFileExists "$INSTDIR\." upgrade publish
upgrade:
    ; Preserve the current installation until extraction and the payload smoke check finish.
    RMDir /r "$Previous"
    IfFileExists "$Previous\." failed
    ClearErrors
    Rename "$INSTDIR" "$Previous"
    IfErrors failed
publish:
    ClearErrors
    Rename "$Stage" "$INSTDIR"
    IfErrors restore

    ; Existing Start menu and sign-in preferences use the stable path.
    ReadRegStr $InstalledVersion HKCU "${UninstallKey}" "DisplayVersion"
    StrCmp $InstalledVersion "" register updateVersion
register:
    ClearErrors
    CreateDirectory "$SMPROGRAMS\DICE"
    CreateShortcut "$SMPROGRAMS\DICE\DICE.lnk" "$INSTDIR\Dice.exe"
    WriteRegStr HKCU "${UninstallKey}" "DisplayName" "DICE"
    WriteRegStr HKCU "${UninstallKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegStr HKCU "${UninstallKey}" "Publisher" "DOUL"
    IfErrors rollbackPublished
updateVersion:
    ClearErrors
    WriteRegStr HKCU "${UninstallKey}" "DisplayVersion" "${DICE_VERSION}"
    IfErrors rollbackPublished
    Goto done
rollbackPublished:
    ClearErrors
    Rename "$INSTDIR" "$Stage"
    IfErrors recoveryNeeded
    StrCmp $InstalledVersion "" 0 restore
    DeleteRegKey HKCU "${UninstallKey}"
    Delete "$SMPROGRAMS\DICE\DICE.lnk"
    RMDir "$SMPROGRAMS\DICE"
restore:
    IfFileExists "$Previous\Dice.exe" 0 failed
    ClearErrors
    Rename "$Previous" "$INSTDIR"
    IfErrors recoveryNeeded
    Goto failed
recoveryNeeded:
    SetErrorLevel 3
    MessageBox MB_OK|MB_ICONSTOP "DICE setup could not restore the previous application. Run setup again after closing other DICE processes." /SD IDOK
    Abort
failed:
    SetOutPath "$LOCALAPPDATA\Programs\DOUL"
    RMDir /r "$Stage"
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "DICE setup could not finish. Close DICE and retry setup." /SD IDOK
    Abort
done:
    SetErrorLevel 0
SectionEnd

Function un.onInit
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\DOUL\DICE"
    Call un.AcquireInstallLock
    Call un.CheckInstallDirectories
FunctionEnd

Section "Uninstall"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "DOUL-DICE"
    DeleteRegKey HKCU "${UninstallKey}"
    Delete "$SMPROGRAMS\DICE\DICE.lnk"
    RMDir "$SMPROGRAMS\DICE"
    SetOutPath "$LOCALAPPDATA\Programs\DOUL"
    !include "${UNINSTALL_LIST}"
    Delete "$INSTDIR\Uninstall.exe"
    RMDir "$INSTDIR"
    RMDir /r "$INSTDIR.stage"
    RMDir /r "$INSTDIR.previous"
SectionEnd
