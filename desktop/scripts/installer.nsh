; Registers NareN in Windows "Default apps". Windows itself asks the person to choose.
!macro customInstall
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser" "" "NareN Web Browser"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities" "ApplicationName" "NareN Web Browser"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities" "ApplicationDescription" "Browse Smarter. Faster. Safer."
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities" "ApplicationIcon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities\StartMenu" "StartMenuInternet" "NareNBrowser"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities\URLAssociations" "http" "NareNHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities\URLAssociations" "https" "NareNHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities\FileAssociations" ".html" "NareNHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities\FileAssociations" ".htm" "NareNHTML"
  WriteRegStr SHCTX "Software\Classes\NareNHTML" "" "NareN Web Document"
  WriteRegStr SHCTX "Software\Classes\NareNHTML\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\NareNHTML\Application" "ApplicationName" "NareN Web Browser"
  WriteRegStr SHCTX "Software\Classes\NareNHTML\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\RegisteredApplications" "NareN Web Browser" "Software\Clients\StartMenuInternet\NareNBrowser\Capabilities"
!macroend
!macro customUnInstall
  DeleteRegKey SHCTX "Software\Clients\StartMenuInternet\NareNBrowser"
  DeleteRegKey SHCTX "Software\Classes\NareNHTML"
  DeleteRegValue SHCTX "Software\RegisteredApplications" "NareN Web Browser"
!macroend
