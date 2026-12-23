# ==============================================================================
# Arcadia OS — Instalador do Motor Android TV Nativo & Bridge para Windows 10/11
# Uso rápido no PowerShell:
#   irm https://arcadia-os.vercel.app/install-windows.ps1 | iex
# ==============================================================================

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl    = "https://arcadia-os.vercel.app"
$ArcadiaDir = Join-Path $env:LOCALAPPDATA "ArcadiaOS"
$ToolsDir   = Join-Path $ArcadiaDir "platform-tools"
$AdbExe     = Join-Path $ToolsDir "adb.exe"
$BridgePath = Join-Path $ArcadiaDir "arcadia_bridge.py"

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "   ARCADIA OS - MOTOR ANDROID NATIVO PARA WINDOWS (WSA + ADB)    " -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""

New-Item -ItemType Directory -Force -Path $ArcadiaDir | Out-Null

# 1. Garantir Python 3 instalado (ignorando o stub vazio da Windows Store)
function Get-WorkingPython {
    foreach ($cmd in @("python", "py")) {
        try {
            $ver = & $cmd -c "import sys; print(sys.executable)" 2>$null
            if ($LASTEXITCODE -eq 0 -and $ver -and ($ver -notmatch "WindowsApps\\python\.exe")) {
                return $ver.Trim()
            }
        } catch {}
    }
    $localPy = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($localPy) { return $localPy.FullName }
    return $null
}

$PythonExe = Get-WorkingPython
if (-not $PythonExe) {
    Write-Host "[1/5] Python 3 não encontrado. Instalando Python 3.12 via Winget..." -ForegroundColor Yellow
    winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    $PythonExe = Get-WorkingPython
    if (-not $PythonExe) {
        throw "Não foi possível localizar o Python após a instalação. Feche e abra o PowerShell e tente novamente."
    }
}
$PythonwExe = Join-Path (Split-Path $PythonExe -Parent) "pythonw.exe"
if (-not (Test-Path $PythonwExe)) { $PythonwExe = $PythonExe }
Write-Host "[1/5] Python localizado: $PythonExe" -ForegroundColor Green

# 2. Instalar Google Platform-Tools (ADB Oficial)
if (-not (Test-Path $AdbExe)) {
    Write-Host "[2/5] Baixando Android Platform-Tools oficial (ADB)..." -ForegroundColor Cyan
    $ZipPath = Join-Path $ArcadiaDir "platform-tools.zip"
    Invoke-WebRequest -Uri "https://dl.google.com/android/repository/platform-tools-latest-windows.zip" -OutFile $ZipPath -UseBasicParsing
    Expand-Archive -Path $ZipPath -DestinationPath $ArcadiaDir -Force
    Remove-Item $ZipPath -Force -ErrorAction SilentlyContinue
}
Write-Host "[2/5] ADB pronto em: $AdbExe" -ForegroundColor Green

# 3. Baixar e iniciar o Arcadia Native Bridge (http://127.0.0.1:8765)
Write-Host "[3/5] Instalando Arcadia Native Bridge..." -ForegroundColor Cyan
Invoke-WebRequest -Uri "$BaseUrl/bridge/arcadia_bridge.py" -OutFile $BridgePath -UseBasicParsing

# Encerrar instância antiga se houver
Get-CimInstance Win32_Process -Filter "Name LIKE 'python%.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match "arcadia_bridge\.py" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

# Registrar inicialização automática com o Windows (invisível com pythonw)
$RunKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
Set-ItemProperty -Path $RunKey -Name "ArcadiaOSBridge" -Value "`"$PythonwExe`" `"$BridgePath`""

Start-Process -FilePath $PythonwExe -ArgumentList "`"$BridgePath`"" -WindowStyle Hidden
Write-Host "[3/5] Arcadia Bridge iniciado em segundo plano (porta 8765) e configurado no boot!" -ForegroundColor Green

# 4. Verificar Windows Subsystem for Android (WSA com Google Play Store)
$WsaPkg = Get-AppxPackage -Name "*WindowsSubsystemForAndroid*" -ErrorAction SilentlyContinue
if (-not $WsaPkg) {
    Write-Host ""
    Write-Host "[4/5] O Windows Subsystem for Android (WSA com Google Play Store) ainda não está instalado." -ForegroundColor Yellow
    $Choice = Read-Host "Deseja baixar e instalar automaticamente o WSA com Google Play Store agora? (S/N)"
    if ($Choice -match "^[Ss]") {
        $IsAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        if (-not $IsAdmin) {
            Write-Host "Atenção: Para instalar o WSA pela primeira vez, abra o PowerShell como ADMINISTRADOR e rode novamente este comando." -ForegroundColor Red
            return
        }

        # Verificar recursos de virtualização do Windows
        $NeedReboot = $false
        foreach ($feat in @("VirtualMachinePlatform", "HypervisorPlatform")) {
            $st = Get-WindowsOptionalFeature -Online -FeatureName $feat -ErrorAction SilentlyContinue
            if ($st -and $st.State -ne "Enabled") {
                Write-Host "Ativando recurso do Windows: $feat..." -ForegroundColor Cyan
                $res = Enable-WindowsOptionalFeature -Online -FeatureName $feat -All -NoRestart
                if ($res.RestartNeeded) { $NeedReboot = $true }
            }
        }
        if ($NeedReboot) {
            Write-Host ""
            Write-Host "IMPORTANTE: Os recursos de Virtualização do Windows foram ativados!" -ForegroundColor Yellow
            Write-Host "Reinicie o computador agora e execute este comando novamente para concluir a instalação do WSA." -ForegroundColor Yellow
            return
        }

        # Garantir 7-Zip para extrair pacote .7z oficial do WSABuilds
        $SevenZip = "C:\Program Files\7-Zip\7z.exe"
        if (-not (Test-Path $SevenZip)) {
            Write-Host "Instalando 7-Zip via Winget..." -ForegroundColor Cyan
            winget install -e --id 7zip.7zip --accept-package-agreements --accept-source-agreements
        }

        $WinBuild = [Environment]::OSVersion.Version.Build
        $IsWin11  = ($WinBuild -ge 22000)
        Write-Host "Consultando versão mais recente do WSABuilds (Google Play Store integrada)..." -ForegroundColor Cyan
        $Releases = Invoke-RestMethod -Uri "https://api.github.com/repos/MustardChef/WSABuilds/releases?per_page=8" -Headers @{ "User-Agent" = "ArcadiaOS" }

        $AssetUrl = $null
        foreach ($rel in $Releases) {
            if ($IsWin11 -and ($rel.tag_name -match "^Windows_11_") -and ($rel.tag_name -notmatch "arm64")) {
                $asset = $rel.assets | Where-Object { $_.name -match "x64.*GApps-13\.0-NoAmazon\.7z$" -and $_.name -notmatch "magisk" } | Select-Object -First 1
                if ($asset) { $AssetUrl = $asset.browser_download_url; break }
            }
            if ((-not $IsWin11) -and ($rel.tag_name -match "^Windows_10_") -and ($rel.tag_name -notmatch "arm64")) {
                $asset = $rel.assets | Where-Object { $_.name -match "x64.*GApps-13\.0-NoAmazon_Windows_10\.7z$" -and $_.name -notmatch "magisk" } | Select-Object -First 1
                if ($asset) { $AssetUrl = $asset.browser_download_url; break }
            }
        }

        if (-not $AssetUrl) {
            throw "Não foi possível localizar o pacote WSABuilds automaticamente. Acesse https://github.com/MustardChef/WSABuilds/releases"
        }

        $WsaArchive = Join-Path $ArcadiaDir "WSABuilds.7z"
        $WsaDest    = "C:\ArcadiaWSA"
        Write-Host "Baixando WSA + Google Play Store (~700MB). Aguarde..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri $AssetUrl -OutFile $WsaArchive -UseBasicParsing

        Write-Host "Extraindo para $WsaDest (NÃO apague esta pasta após instalar)..." -ForegroundColor Cyan
        New-Item -ItemType Directory -Force -Path $WsaDest | Out-Null
        & $SevenZip x $WsaArchive "-o$WsaDest" -y | Out-Null
        Remove-Item $WsaArchive -Force -ErrorAction SilentlyContinue

        $InstallPs1 = Get-ChildItem -Path $WsaDest -Filter "Install.ps1" -Recurse | Select-Object -First 1
        if ($InstallPs1) {
            Push-Location $InstallPs1.DirectoryName
            powershell.exe -ExecutionPolicy Bypass -File $InstallPs1.FullName
            Pop-Location
        }
    }
} else {
    Write-Host "[4/5] Windows Subsystem for Android já está instalado!" -ForegroundColor Green
}

# 5. Conectar ADB e instalar APKs nativos de Smart TV
Write-Host ""
Write-Host "[5/5] Conectando ao Android Nativo (ADB 127.0.0.1:58526)..." -ForegroundColor Cyan
$WsaClient = Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps\WsaClient.exe"
if (Test-Path $WsaClient) {
    Start-Process $WsaClient -ErrorAction SilentlyContinue
    Write-Host "DICA: Na janela do Subsistema Windows para Android -> Aba 'Desenvolvedor', deixe 'Modo de desenvolvedor' ATIVADO." -ForegroundColor Yellow
}

& $AdbExe connect 127.0.0.1:58526 | Out-Null

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "   ARCADIA OS WINDOWS BRIDGE PRONTO E CONECTADO!                 " -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "Abrindo Arcadia OS (https://arcadia-os.vercel.app)..."
Start-Process "https://arcadia-os.vercel.app"
