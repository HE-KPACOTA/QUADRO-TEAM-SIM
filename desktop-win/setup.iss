#define Product "QUADRO.TEAM SIM"
#define Binary "QUADRO-SIM.exe"
[Setup]
AppId={{04C0E098-7545-4AAB-9C18-66856E43FB09}
AppName={#Product}
AppPublisher=QUADRO.TEAM
AppVersion={#QuadroVersion}
VersionInfoVersion={#QuadroVersion}.0
AppPublisherURL=https://sim.quadro.team/
AppSupportURL=https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/issues
DefaultDirName={localappdata}\Programs\QUADRO.TEAM SIM
DefaultGroupName={#Product}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Windows 10 22H2 and later. Windows 11 uses NT 10.0 too.
MinVersion=10.0.19045
SetupIconFile={#QuadroRoot}\resources\QUADRO.ico
UninstallDisplayIcon={app}\resources\QUADRO.ico
OutputBaseFilename=QUADRO-SIM-Setup-x64
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
[Files]
Source: "{#QuadroRoot}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\{#Product}"; Filename: "{app}\{#Binary}"; AppUserModelID: "team.quadro.sim.desktop"; IconFilename: "{app}\resources\QUADRO.ico"
Name: "{autodesktop}\{#Product}"; Filename: "{app}\{#Binary}"; AppUserModelID: "team.quadro.sim.desktop"; IconFilename: "{app}\resources\QUADRO.ico"; Tasks: desktopicon
[Run]
Filename: "{app}\{#Binary}"; Description: "{cm:LaunchProgram,{#StringChange(Product, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
