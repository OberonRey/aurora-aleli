; Instalador de Aurora Aleli. Lo llama construir-instalador.ps1, que prepara la carpeta {#Origen}.
#ifndef Version
  #error Falta la versión
#endif
#define Nombre "Aurora Aleli"
#define Exe "Aurora Aleli.exe"

[Setup]
AppId={{8B0B2C64-7A55-4C0D-9B0E-3F1D6E2A9C47}
AppName={#Nombre}
AppVersion={#Version}
AppVerName={#Nombre} {#Version}
AppPublisher=OberonRey
AppPublisherURL=https://github.com/OberonRey/aurora-aleli
AppSupportURL=https://github.com/OberonRey/aurora-aleli/issues
AppUpdatesURL=https://github.com/OberonRey/aurora-aleli/releases
VersionInfoVersion={#Version}
DefaultDirName={autopf}\{#Nombre}
DisableDirPage=no
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
AppMutex=AuroraAleliAbierta
CloseApplications=no
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\{#Exe}
UninstallDisplayName={#Nombre}
WizardStyle=modern
ChangesAssociations=yes
OutputDir={#Salida}
; La ligera descarga cada modelo de IA cuando hace falta. Instalarla encima de la completa conserva los que ya hubiera.
#ifdef Ligera
OutputBaseFilename=Aurora-Aleli-{#Version}-instalador-ligero
#else
OutputBaseFilename=Aurora-Aleli-{#Version}-instalador
#endif
Compression=lzma2/fast
LZMANumBlockThreads=4
SolidCompression=no

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
es.Lightroom=Conectar con Lightroom Classic (Editar en › Aurora Aleli)
en.Lightroom=Connect to Lightroom Classic (Edit In › Aurora Aleli)
es.Programas=Otros programas:
en.Programas=Other programs:
es.Conectando=Conectando con Lightroom Classic…
en.Conectando=Connecting to Lightroom Classic…
es.Foto=Foto
en.Foto=Photo
es.DatosTitulo=Tu biblioteca
en.DatosTitulo=Your library
es.DatosSub=¿Ya usabas Aurora Aleli sin instalar?
en.DatosSub=Did you already use Aurora Aleli without installing it?
es.DatosTexto=Elige la carpeta donde estaba el programa y copiaré aquí tus carpetas, revelados y estrellas. La carpeta anterior no cambia. Si es la primera vez que lo usas, deja el campo vacío.
en.DatosTexto=Choose the folder where the program was and your folders, edits and stars will be copied here. The old folder is not changed. If this is your first time, leave the field empty.
es.DatosCampo=Carpeta anterior de Aurora Aleli:
en.DatosCampo=Previous Aurora Aleli folder:
es.DatosMal=En esa carpeta no hay una biblioteca de Aurora Aleli. Elige la que contiene «Datos», o deja el campo vacío.
en.DatosMal=There is no Aurora Aleli library in that folder. Choose the one that contains "Datos", or leave the field empty.
es.DatosCopia=No se pudo copiar toda tu biblioteca anterior. Sigue intacta en su carpeta.
en.DatosCopia=Your previous library could not be fully copied. It is still intact in its folder.
es.SinWeb=Aurora Aleli necesita Microsoft Edge WebView2, y no lo encuentro en este PC. Instálalo desde la web de Microsoft antes de abrir el programa.
en.SinWeb=Aurora Aleli needs Microsoft Edge WebView2, which was not found on this PC. Install it from Microsoft's website before opening the program.
es.Borrar=¿Borrar también tu biblioteca de Aurora Aleli: revelados, estrellas, proyectos y copias de seguridad? No se puede deshacer.%n%nTus fotos no se tocan. Si eliges No, se conserva por si vuelves a instalarlo.
en.Borrar=Also delete your Aurora Aleli library: edits, stars, projects and backups? This cannot be undone.%n%nYour photos are not touched. Choose No to keep it in case you install it again.

[Tasks]
Name: "escritorio"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "lightroom"; Description: "{cm:Lightroom}"; GroupDescription: "{cm:Programas}"; Check: HayLightroom

[Files]
Source: "{#Origen}\{#Exe}"; DestDir: "{app}"; Flags: ignoreversion
#ifndef Ligera
Source: "{#Origen}\modelos\*"; DestDir: "{app}\modelos"; Flags: ignoreversion
#endif
Source: "{#Origen}\Licencias\*"; DestDir: "{app}\Licencias"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\{#Nombre}"; Filename: "{app}\{#Exe}"
Name: "{autodesktop}\{#Nombre}"; Filename: "{app}\{#Exe}"; Tasks: escritorio

[Registry]
; Aparece en «Abrir con» para las fotos, sin cambiar el programa con el que se abren.
Root: HKA; Subkey: "Software\Classes\Applications\{#Exe}"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "{#Nombre}"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\Applications\{#Exe}\DefaultIcon"; ValueType: string; ValueData: """{app}\{#Exe}"",0"
Root: HKA; Subkey: "Software\Classes\Applications\{#Exe}\shell\open\command"; ValueType: string; ValueData: """{app}\{#Exe}"" ""%1"""
#define Tipo(str E) "Root: HKA; Subkey: ""Software\Classes\Applications\" + Exe + "\SupportedTypes""; ValueType: string; ValueName: ""." + E + """; ValueData: """"" + NewLine + "Root: HKA; Subkey: ""Software\Classes\." + E + "\OpenWithList\" + Exe + """; Flags: uninsdeletekey" + NewLine
#emit Tipo("arw") + Tipo("cr2") + Tipo("cr3") + Tipo("nef") + Tipo("raf") + Tipo("orf") + Tipo("rw2") + Tipo("dng") + Tipo("pef") + Tipo("srw")
#emit Tipo("tif") + Tipo("tiff") + Tipo("jpg") + Tipo("jpeg") + Tipo("png") + Tipo("webp") + Tipo("avif")

[Run]
Filename: "{app}\{#Exe}"; Parameters: "--conectar-lightroom"; StatusMsg: "{cm:Conectando}"; Tasks: lightroom
Filename: "{app}\{#Exe}"; Description: "{cm:LaunchProgram,{#Nombre}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\{#Exe}"; Parameters: "--desconectar-lightroom"; RunOnceId: "lightroom"

[UninstallDelete]
Type: files; Name: "{app}\Aurora Aleli para Lightroom.exe"
Type: filesandordirs; Name: "{app}\Datos\navegador"
; Los modelos que haya descargado la app.
Type: filesandordirs; Name: "{app}\modelos"

[Code]
var
  Antes: TWizardPage;
  CampoAntes: TNewEdit;

function HayLightroom: Boolean;
begin
  Result := DirExists(ExpandConstant('{userappdata}\Adobe\Lightroom'));
end;

function HayWebView: Boolean;
var
  V: String;
begin
  Result := (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V)
    or RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V)) and (V <> '') and (V <> '0.0.0.0');
end;

{ La carpeta «Datos» de una versión sin instalar: vale elegir la del programa o la propia «Datos». }
function DatosDe(D: String): String;
begin
  Result := '';
  D := RemoveBackslashUnlessRoot(Trim(D));
  if D = '' then Exit;
  if FileExists(AddBackslash(D) + 'Datos\recetas.json') or FileExists(AddBackslash(D) + 'Datos\carpetas.json') then
    Result := AddBackslash(D) + 'Datos'
  else if (CompareText(ExtractFileName(D), 'Datos') = 0) and (FileExists(AddBackslash(D) + 'recetas.json') or FileExists(AddBackslash(D) + 'carpetas.json')) then
    Result := D;
end;

procedure ElegirAntes(Sender: TObject);
var
  D: String;
begin
  D := CampoAntes.Text;
  if BrowseForFolder(CustomMessage('DatosCampo'), D, False) then CampoAntes.Text := D;
end;

procedure InitializeWizard;
var
  Texto, Rotulo: TNewStaticText;
  Boton: TNewButton;
begin
  { Página propia: la de carpetas de Inno Setup no admite el campo vacío y aquí es opcional. }
  Antes := CreateCustomPage(wpSelectDir, CustomMessage('DatosTitulo'), CustomMessage('DatosSub'));
  Texto := TNewStaticText.Create(Antes);
  Texto.Parent := Antes.Surface;
  Texto.Width := Antes.SurfaceWidth;
  Texto.Anchors := [akLeft, akTop, akRight];
  Texto.WordWrap := True;
  Texto.Caption := CustomMessage('DatosTexto');
  Texto.AdjustHeight;
  Rotulo := TNewStaticText.Create(Antes);
  Rotulo.Parent := Antes.Surface;
  Rotulo.Top := Texto.Top + Texto.Height + ScaleY(16);
  Rotulo.Caption := CustomMessage('DatosCampo');
  Boton := TNewButton.Create(Antes);
  Boton.Parent := Antes.Surface;
  Boton.Caption := SetupMessage(msgButtonWizardBrowse);
  Boton.Width := WizardForm.DirBrowseButton.Width;
  Boton.Height := WizardForm.DirBrowseButton.Height;
  Boton.Left := Antes.SurfaceWidth - Boton.Width;
  Boton.Top := Rotulo.Top + Rotulo.Height + ScaleY(6);
  Boton.Anchors := [akTop, akRight];
  Boton.OnClick := @ElegirAntes;
  CampoAntes := TNewEdit.Create(Antes);
  CampoAntes.Parent := Antes.Surface;
  CampoAntes.Top := Boton.Top + (Boton.Height - CampoAntes.Height) div 2;
  CampoAntes.Width := Boton.Left - ScaleX(10);
  CampoAntes.Anchors := [akLeft, akTop, akRight];
  CampoAntes.Text := ExpandConstant('{param:biblioteca|}');
  Rotulo.FocusControl := CampoAntes;
  CampoAntes.TabOrder := Boton.TabOrder;
end;

{ Si ya hay una biblioteca donde se va a instalar, es una actualización: no se pregunta. }
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = Antes.ID) and DirExists(AddBackslash(WizardDirValue) + 'Datos');
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = Antes.ID) and (Trim(CampoAntes.Text) <> '') and (DatosDe(CampoAntes.Text) = '') then
  begin
    SuppressibleMsgBox(CustomMessage('DatosMal'), mbError, MB_OK, IDOK);
    Result := False;
  end;
end;

function Copiar(De, A: String): Boolean;
var
  F: TFindRec;
begin
  Result := ForceDirectories(A);
  if Result and FindFirst(AddBackslash(De) + '*', F) then
  try
    repeat
      if (F.Name = '.') or (F.Name = '..') then Continue;
      if F.Attributes and FILE_ATTRIBUTE_DIRECTORY <> 0 then
      begin
        { La caché del navegador y los avisos entre ventanas se crean solos. }
        if (CompareText(F.Name, 'navegador') <> 0) and (CompareText(F.Name, 'entrada') <> 0) then
          Result := Copiar(AddBackslash(De) + F.Name, AddBackslash(A) + F.Name) and Result;
      end
      else
        Result := CopyFile(AddBackslash(De) + F.Name, AddBackslash(A) + F.Name, True) and Result;
    until not FindNext(F);
  finally
    FindClose(F);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  D, A: String;
begin
  if CurStep <> ssPostInstall then Exit;
  D := DatosDe(CampoAntes.Text);
  A := ExpandConstant('{app}\Datos');
  if (D <> '') and not DirExists(A) then
    if not Copiar(D, A) then SuppressibleMsgBox(CustomMessage('DatosCopia'), mbError, MB_OK, IDOK);
  if not HayWebView then SuppressibleMsgBox(CustomMessage('SinWeb'), mbInformation, MB_OK, IDOK);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  D: String;
begin
  if CurUninstallStep <> usPostUninstall then Exit;
  D := ExpandConstant('{app}\Datos');
  if DirExists(D) and not UninstallSilent then
    if MsgBox(CustomMessage('Borrar'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
    begin
      DelTree(D, True, True, True);
      RemoveDir(ExpandConstant('{app}'));
    end;
end;
