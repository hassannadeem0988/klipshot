; Klipshot Custom Installer Script
; Adds custom styling to the installer

; Custom page styling and text
!define MUI_WELCOMEPAGE_TITLE "Welcome to Klipshot Setup"
!define MUI_WELCOMEPAGE_TEXT "Klipshot is a powerful screenshot and image editing tool.$\r$\n$\r$\nThis wizard will guide you through the installation.$\r$\n$\r$\nClick Next to continue."

; License page customization
!define MUI_LICENSEPAGE_TEXT_TOP "Please review the license agreement before installing Klipshot."
!define MUI_LICENSEPAGE_TEXT_BOTTOM "If you accept the terms of the agreement, click I Agree to continue. You must accept the agreement to install Klipshot."
!define MUI_LICENSEPAGE_BUTTON "I &Agree"

; Directory page customization
!define MUI_DIRECTORYPAGE_TEXT_TOP "Setup will install Klipshot in the following folder.$\r$\n$\r$\nTo install in a different folder, click Browse and select another folder."

; Installation page customization
!define MUI_INSTFILESPAGE_FINISHHEADER_TEXT "Installation Complete"
!define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT "Klipshot has been successfully installed on your computer."

; Finish page customization
!define MUI_FINISHPAGE_TITLE "Completing Klipshot Setup"
!define MUI_FINISHPAGE_TEXT "Klipshot has been installed on your computer.$\r$\n$\r$\nClick Finish to close Setup."
!define MUI_FINISHPAGE_RUN_TEXT "Launch Klipshot"
!define MUI_FINISHPAGE_LINK "Visit Klipshot Website"
!define MUI_FINISHPAGE_LINK_LOCATION "https://klipshot.app"

; Uninstaller customization
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Setup will uninstall Klipshot from your computer."

; Custom function to display installation success message
Function .onInstSuccess
  MessageBox MB_OK "Klipshot has been successfully installed!$\r$\n$\r$\nGlobal Hotkeys:$\r$\nF6 - Region Capture$\r$\nF7 - Fullscreen Capture$\r$\nF9 - Window Capture"
FunctionEnd

; Custom function for uninstall success
Function un.onUninstSuccess
  MessageBox MB_OK "Klipshot has been successfully removed from your computer."
FunctionEnd
