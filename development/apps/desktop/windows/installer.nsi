Unicode true
!include "x64.nsh"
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
VIAddVersionKey "ProductName" "DICE"
VIAddVersionKey "FileDescription" "DICE desktop installer"
VIAddVersionKey "CompanyName" "DOUL"
VIAddVersionKey "LegalCopyright" "DOUL"
VIAddVersionKey "FileVersion" "${DICE_VERSION}"

Function .onInit
    ${IfNot} ${RunningX64}
        MessageBox MB_OK|MB_ICONSTOP "DICE requires 64-bit Windows."
        Abort
    ${EndIf}
FunctionEnd

Section "DICE"
    SetOutPath "$INSTDIR"
    File /r "${PUBLISH_DIR}/*"
    CreateDirectory "$SMPROGRAMS\DICE"
    CreateShortcut "$SMPROGRAMS\DICE\DICE.lnk" "$INSTDIR\Dice.exe"
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE" "DisplayName" "DICE"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE" "DisplayVersion" "${DICE_VERSION}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE" "Publisher" "DOUL"
SectionEnd

Section "Uninstall"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "DOUL-DICE"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DOUL-DICE"
    Delete "$SMPROGRAMS\DICE\DICE.lnk"
    RMDir "$SMPROGRAMS\DICE"
    !include "${UNINSTALL_LIST}"
    Delete "$INSTDIR\Uninstall.exe"
    RMDir "$INSTDIR"
SectionEnd
