[Setup]
AppId=AIVA.Connect.Windows
AppName=AIVA Connect
AppVersion=0.2.0
DefaultDirName={localappdata}\Programs\AIVA Connect
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
DisableProgramGroupPage=yes
OutputDir=..\..\dist
OutputBaseFilename=AIVA-Connect-Setup-x64
SetupIconFile=..\build\aiva.ico
UninstallDisplayIcon={app}\AIVA.exe
Compression=lzma2
SolidCompression=yes
AppMutex=Local\AivaConnectDesktop

[Files]
Source: "..\..\dist\AIVA\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{userprograms}\AIVA Connect"; Filename: "{app}\AIVA.exe"; WorkingDir: "{app}"

[Run]
Filename: "{app}\AIVA.exe"; Description: "Open AIVA Connect"; Flags: nowait postinstall skipifsilent
