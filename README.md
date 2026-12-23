<p align="center">
  <img src="assets/arcadia-os-logo.jpg" alt="ArcadiaOS Logo" width="360" />
</p>

<h1 align="center">Arcadia OS — Web Edition (PWA) 🎮📺</h1>

<p align="center">
  <strong>Console Gaming &amp; Smart TV Hub Universal no Navegador</strong> — Zero formatação, compatível com Windows, Linux, Mac e Smart TVs.
</p>

<p align="center">
  <a href="https://arcadia-os.vercel.app"><strong>🌐 Acessar Arcadia OS Ao Vivo: https://arcadia-os.vercel.app</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Web%20PWA%20%7C%20Windows%20%7C%20Linux-00d2ff" alt="Platform" />
  <img src="https://img.shields.io/badge/Input-Gamepad%20%7C%20TV%20Remote%20%7C%20Keyboard-a855f7" alt="Input" />
  <img src="https://img.shields.io/badge/Deploy-Vercel%20Ready-black" alt="Vercel" />
  <img src="https://img.shields.io/badge/License-MIT-green" alt="License" />
</p>

---

**Arcadia OS** transforma qualquer computador ligado à TV em um **Console de Sala + Smart TV** instantaneamente pela Web (Progressive Web App instalável em tela cheia), sem precisar formatar disco, criar Dual-Boot ou configurar containers complexos.

## 🌟 Principais Recursos

* **🔀 Arcadia Dual Portal (Tela Dividida):** Escolha ao abrir entre **🎮 JOGOS** e **📺 SMART TV** usando Gamepad (Xbox / PlayStation / Genérico), Controle Remoto Bluetooth ou Teclado/Mouse.
* **🎮 Modo Console & Cloud Gaming:**
  * Dispara o **Steam Big Picture** instalado no seu PC Windows ou Linux via protocolo nativo (`steam://open/bigpicture`), além de Epic Games e GOG.
  * Acesso direto a **Xbox Cloud Gaming (xCloud)**, **NVIDIA GeForce NOW**, **Boosteroid** e **Amazon Luna**.
  * **Emuladores Web** (RetroArch Web, DOS.Zone) + **Arcadia Neon Pong 60fps** integrado para testar a resposta do controle na hora.
* **📺 Modo Smart TV (Interface 10-Foot Leanback):**
  * Grade organizada para TV com **YouTube TV (`youtube.com/tv`)**, **Netflix**, **Prime Video**, **Disney+**, **Max**, **Globoplay**, **Crunchyroll**, **Pluto TV (Canais Ao Vivo Grátis)**, **Twitch**, **Spotify** e **Plex**.
  * **🎬 Arcadia Cinema Player Integrado:** Reproduz arquivos de vídeo locais do seu computador (`.mp4`, `.mkv`, `.webm`) sem upload e streams do YouTube direto na interface.
* **🏪 Loja de Aplicativos Arcadia:** Instale ou remova canais e apps da tela inicial com 1 botão (`A` / `OK`), ou cadastre seus próprios links, servidores locais (ex: Jellyfin) e atalhos de jogos (`steam://rungameid/...`).
* **🧭 Motor de Navegação Espacial 2D:** Navegação fluida por matriz geométrica com suporte completo à HTML5 Gamepad API, D-Pad de controles Bluetooth de TV e feedback sonoro sintetizado em tempo real (Web Audio API).
* **📲 Instalável como App Nativo (PWA):** No Chrome ou Edge, clique em **Instalar App** para fixar o Arcadia OS na barra de tarefas ou inicialização do Windows/Linux em tela cheia sem bordas.

---

## 📁 Estrutura do Projeto

```text
arcadia-os/
├── assets/
│   ├── arcadia-os-logo.jpg     # Identidade visual oficial Arcadia OS
│   └── icon.svg                # Emblema vetorial minimalista (PWA & Favicon)
├── css/
│   └── styles.css              # Design System 10-Foot UI (4K / Glassmorphism)
├── js/
│   ├── app.js                  # Roteador de telas, Loja de Apps e PWA Manager
│   ├── audio.js                # Sintetizador de áudio de console (Web Audio API)
│   ├── catalog.js              # Catálogo curado de Jogos, Cloud e Smart TV
│   ├── input.js                # Motor de navegação espacial 2D (Gamepad & Controle)
│   └── player.js               # Cinema Player local/YouTube + Jogo Neon Pong 60fps
├── index.html                  # Aplicação principal Arcadia OS
├── manifest.webmanifest        # Manifesto PWA Fullscreen Landscape
├── sw.js                       # Service Worker para cache rápido
└── vercel.json                 # Configuração zero-build para deploy na Vercel
```

---

## 🕹️ Atalhos de Controle (Gamepad & Controle Remoto)

| Ação | Gamepad (Xbox / PS) | Controle Remoto / Teclado |
| :--- | :--- | :--- |
| **Navegar na Grade** | Analógico Esq. / D-Pad | Setas `◄` `►` `▲` `▼` |
| **Confirmar / Abrir** | `A` / `✕` | `Enter` / `OK` / `Espaço` |
| **Voltar ao Dual Portal** | `B` / `◯` | `ESC` / `Backspace` / `Voltar` |
| **Abrir Loja de Apps** | `X` / `▢` | Botão `🏪 Loja` |
| **Tela Cheia** | `Y` / `△` | Tecla `F` ou `F11` |
| **Alternar Jogos ⇄ TV** | `LB` / `RB` | Abas superiores |

---

## 🚀 Rodando Localmente ou Fazendo Deploy

### Na Vercel (Recomendado)
O repositório está 100% pronto para deploy estático instantâneo na **Vercel** (`vercel.json` incluso) — basta importar `JMoraaeess/arcadia-os` na Vercel.

### Localmente (Qualquer PC)
```bash
git clone https://github.com/JMoraaeess/arcadia-os.git
cd arcadia-os
python -m http.server 8080
```
Depois acesse `http://localhost:8080` no navegador.

---

## 📄 Licença & Aviso Legal

Distribuído sob a licença MIT. Veja `LICENSE` para mais informações.

> [!NOTE]
> **Marcas Registradas:** Steam é marca registrada da Valve Corporation. Xbox é marca registrada da Microsoft. GeForce NOW é marca registrada da NVIDIA. Todos os nomes de serviços de streaming citados pertencem aos seus respectivos proprietários. O Arcadia OS é um hub web independente de código aberto e apenas direciona o usuário às páginas/protocolos oficiais de cada serviço.
