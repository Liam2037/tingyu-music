Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 32
Name "听屿音乐"
Caption "安装 听屿音乐"
BrandingText "听屿音乐 · 无损音乐，NAS 直连"
OutFile "{{OUTFILE}}"
InstallDir "$LOCALAPPDATA\Programs\Tingyu Music"
InstallDirRegKey HKCU "Software\TingyuMusic" "InstallDir"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "{{VERSION4}}"
VIAddVersionKey "ProductName" "听屿音乐"
VIAddVersionKey "FileDescription" "听屿音乐安装程序"
VIAddVersionKey "CompanyName" "Tingyu Music"
VIAddVersionKey "LegalCopyright" "© 2026 Tingyu Music"
VIAddVersionKey "FileVersion" "{{VERSION}}"
VIAddVersionKey "ProductVersion" "{{VERSION}}"

!include "MUI2.nsh"

!define MUI_ICON "{{ICON}}"
!define MUI_UNICON "{{ICON}}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "欢迎安装 听屿音乐"
!define MUI_WELCOMEPAGE_TEXT "听屿音乐是一款苹果风格的局域网 NAS 无损音乐播放器。$\r$\n$\r$\n它支持飞牛音乐直连、SMB 共享、WebDAV，以及手机本地音乐；内置解码能力可播放 FLAC、DSD、APE、WavPack、ALAC、WAV、AIFF 等格式。$\r$\n$\r$\n点击「下一步」继续。"
!define MUI_DIRECTORYPAGE_TEXT_TOP "请选择 听屿音乐的安装位置。推荐保留默认目录。"
!define MUI_FINISHPAGE_TITLE "听屿音乐已安装完成"
!define MUI_FINISHPAGE_TEXT "听屿音乐已安装到你的电脑。$\r$\n$\r$\n第一次打开时，点击「添加 NAS」：飞牛 OS 用户选择「飞牛音乐」，输入 NAS 地址（例如 http://192.168.1.3:5666）和账号即可同步现有资料库。外出时可切换到「远程访问 · 外出」添加远程地址。$\r$\n$\r$\n音乐只会在你的设备与 NAS 之间传输。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\听屿音乐.exe"
!define MUI_FINISHPAGE_RUN_TEXT "立即启动 听屿音乐"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Section "听屿音乐" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  ; Upgrades overwrite files in place. Clear payload folders/files that newer
  ; builds no longer ship (the 51 unused Chromium locale packs, the removed
  ; WebGPU compiler, and stale renderer assets) so an update also gets smaller.
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources\app"
  Delete "$INSTDIR\dxcompiler.dll"
  File /r "{{APP_SOURCE}}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall Tingyu Music.exe"
  CreateDirectory "$SMPROGRAMS\听屿音乐"
  CreateShortcut "$SMPROGRAMS\听屿音乐\听屿音乐.lnk" "$INSTDIR\听屿音乐.exe" "" "$INSTDIR\听屿音乐.exe" 0
  CreateShortcut "$DESKTOP\听屿音乐.lnk" "$INSTDIR\听屿音乐.exe" "" "$INSTDIR\听屿音乐.exe" 0
  WriteRegStr HKCU "Software\TingyuMusic" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "DisplayName" "听屿音乐"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "DisplayIcon" "$INSTDIR\听屿音乐.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "UninstallString" '"$INSTDIR\Uninstall Tingyu Music.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "DisplayVersion" "{{VERSION}}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "Publisher" "Tingyu Music"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ; Make sure $INSTDIR is populated even when the uninstaller was started
  ; without the installer's context, and never run RMDir from inside the target.
  ReadRegStr $R1 HKCU "Software\TingyuMusic" "InstallDir"
  StrCmp $R1 "" +2
    StrCpy $INSTDIR $R1
  SetOutPath "$TEMP"
  Delete "$DESKTOP\听屿音乐.lnk"
  Delete "$SMPROGRAMS\听屿音乐\听屿音乐.lnk"
  RMDir "$SMPROGRAMS\听屿音乐"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TingyuMusic"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\TingyuMusic"
SectionEnd
