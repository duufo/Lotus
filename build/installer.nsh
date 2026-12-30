!macro customInit
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LotusCloud.Local" "DisplayIcon"
  ${If} $0 != ""
    ${GetParent} "$0" $1
    IfFileExists "$1\LotusCloud.exe" 0 +2
    StrCpy $INSTDIR "$1"
  ${EndIf}
!macroend
!macro customInstall
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LotusCloud.Local" "DisplayIcon"
  ${If} $0 == "$INSTDIR\LotusCloud.exe"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LotusCloud.Local"
    Delete "$INSTDIR\Uninstall.exe"
  ${EndIf}
!macroend
