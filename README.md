<p align="center">
  <img src="assets/arcadia-os-logo.jpg" alt="ArcadiaOS Logo" width="360" />
</p>

<h1 align="center">Arcadia OS — Console Gaming &amp; Native Android TV 🎮📺</h1>

<p align="center">
  <strong>Interface Web/PWA Universal + Motor Android TV Nativo (WSA / ADB) no Windows</strong> — Zero formatação, sem precisar instalar Linux.
</p>

<p align="center">
  <a href="https://arcadia-os.vercel.app"><strong>🌐 Acessar Arcadia OS Ao Vivo: https://arcadia-os.vercel.app</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20%2B%20Web%20PWA-00d2ff" alt="Platform" />
  <img src="https://img.shields.io/badge/Smart%20TV-Native%20Android%20APKs%20(WSA%2FADB)-a855f7" alt="Android Native" />
  <img src="https://img.shields.io/badge/Deploy-Vercel%20Live-black" alt="Vercel" />
  <img src="https://img.shields.io/badge/License-MIT-green" alt="License" />
</p>

---

**Arcadia OS** combina uma interface de sala hospedada na nuvem ([arcadia-os.vercel.app](https://arcadia-os.vercel.app)) com um **Motor Android Nativo para Windows (WSA + Google Play Store + ADB)**. Ao selecionar qualquer aplicativo de **Smart TV**, ele abre **o aplicativo Android `.APK` real instalado no Windows em janela nativa**, **sem redirecionar para sites de navegador**.

## 🌟 Como Funciona

1. **Interface na Nuvem (PWA Fullscreen):** Acesse `https://arcadia-os.vercel.app` (ou instale como App sem bordas pelo Chrome/Edge) e navegue na tela dividida com **Gamepad (Xbox / PlayStation)** ou **Controle Remoto Bluetooth**.
2. **🎮 Modo Jogos (Console PC):**
   * Abre o **Steam Big Picture** nativo do Windows (`steam.exe -gamepadui` / `steam://open/bigpicture`), Epic Games, Xbox Cloud Gaming, GeForce NOW e RetroArch Android.
3. **📺 Modo Smart TV (100% APKs Android Nativos — Zero Sites):**
   * Conectado ao **Arcadia Windows Bridge (`127.0.0.1:8765`)**, cada card aciona diretamente o pacote Android via **WSA / ADB**:
     * **Auto-Instalação 1-Clique via ADB:** Apps como **SmartTube 4K (YouTube TV sem anúncios)**, **Projectivy Launcher TV** e **Aurora Store** são baixados e instalados como `.apk` automaticamente ao clicar!
     * **Google Play Store Oficial Integrada:** Apps como **Netflix**, **Prime Video**, **Disney+**, **Max**, **Globoplay**, **Crunchyroll**, **Pluto TV**, **Twitch**, **Spotify**, **Kodi** e **Stremio** abrem direto como aplicativos Android nativos (e caso ainda não estejam instalados, abrem direto na tela de instalação dentro do **app nativo da Google Play Store / Aurora Store** — nunca em sites web!).
     * **Sideload de qualquer `.APK`:** Envie e instale qualquer arquivo `.apk` baixado no PC direto pela interface do Arcadia.

---

## ⚡ Ativando o Motor Android Nativo no seu Windows (1 Comando)

No seu PC Windows (10 ou 11), abra o **PowerShell como Administrador** e execute:

```powershell
irm https://arcadia-os.vercel.app/install-windows.ps1 | iex
```

**O que este comando configura automaticamente:**
1. Verifica/instala o **Python 3** e o **Android Platform-Tools oficial (`adb.exe`)**.
2. Instala e inicia em segundo plano (invisível no boot via `pythonw`) o **Arcadia Native Bridge** na porta `8765`.
3. Caso você ainda não tenha o Android no Windows, baixa e instala automaticamente o **Windows Subsystem for Android (WSABuilds LTS x64 com Google Play Store integrada)** compatível com o seu Windows 10 ou Windows 11.
4. Conecta o ADB (`127.0.0.1:58526`) ao painel do Arcadia OS.

---

## 📁 Estrutura do Projeto

```text
arcadia-os/
├── assets/
│   ├── arcadia-os-logo.jpg     # Identidade visual oficial Arcadia OS
│   └── icon.svg                # Emblema vetorial minimalista (PWA & Favicon)
├── bridge/
│   └── arcadia_bridge.py       # Servidor local Windows (ADB + WSA + Sideload APK)
├── css/
│   └── styles.css              # Design System 10-Foot UI (4K / Glassmorphism)
├── js/
│   ├── app.js                  # Controlador principal, Loja e Launcher Android
│   ├── audio.js                # Sintetizador de áudio de console (Web Audio API)
│   ├── bridge.js               # Cliente HTTP para o Arcadia Windows Bridge
│   ├── catalog.js              # Catálogo de Jogos PC e Pacotes Android TV (.APK)
│   ├── input.js                # Navegação espacial 2D (Gamepad & Controle Remoto)
│   └── player.js               # Player de vídeo local + Jogo Neon Pong 60fps
├── index.html                  # Interface principal Arcadia OS
├── install-windows.ps1         # Instalador automático 1-clique para Windows 10/11
├── manifest.webmanifest        # Manifesto PWA Fullscreen Landscape
├── sw.js                       # Service Worker PWA
└── vercel.json                 # Configuração de deploy na Vercel
```

---

## 📄 Licença & Aviso Legal

Distribuído sob a licença MIT. Veja `LICENSE` para mais informações.
