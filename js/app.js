// ============================================================================
// Arcadia OS — Core Application Controller, Native Android Launcher & Store
// ============================================================================

const ArcadiaApp = (() => {
  const STORAGE_INSTALLED = 'arcadia_installed_ids_v2';
  const STORAGE_CUSTOM = 'arcadia_custom_apps_v2';

  let currentView = 'portal';
  let storeFilter = 'all';
  let deferredInstallPrompt = null;
  let toastTimer = null;

  // ----------------------- STATE & PERSISTENCE -------------------------------
  function getInstalledIds() {
    try {
      const saved = localStorage.getItem(STORAGE_INSTALLED);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    const defaults = ARCADIA_CATALOG.filter((a) => a.installedByDefault).map((a) => a.id);
    localStorage.setItem(STORAGE_INSTALLED, JSON.stringify(defaults));
    return defaults;
  }

  function saveInstalledIds(ids) {
    localStorage.setItem(STORAGE_INSTALLED, JSON.stringify(ids));
  }

  function getCustomApps() {
    try {
      const saved = localStorage.getItem(STORAGE_CUSTOM);
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomApps(apps) {
    localStorage.setItem(STORAGE_CUSTOM, JSON.stringify(apps));
  }

  function getAllApps() {
    return [...ARCADIA_CATALOG, ...getCustomApps()];
  }

  function getInstalledAppsByHub(hub) {
    const installedSet = new Set(getInstalledIds());
    return getAllApps().filter((app) => app.hub === hub && (installedSet.has(app.id) || app.isCustom));
  }

  // ----------------------- NAVIGATION & ROUTING ------------------------------
  function navigate(view, playSound = true) {
    if (!['portal', 'games', 'tv'].includes(view)) view = 'portal';
    closeAllModals(false);

    currentView = view;
    document.body.setAttribute('data-theme', view);

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${view}`);
    });

    document.querySelectorAll('.nav-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === view);
    });

    if (playSound) ArcadiaAudio.tab();
    if (view === 'games') renderHub('games');
    if (view === 'tv') renderHub('tv');

    setTimeout(() => ArcadiaInput.focusFirstInView(), 30);
  }

  function handleBack() {
    const openModal = document.querySelector('.modal-backdrop.open');
    if (openModal) {
      ArcadiaAudio.back();
      closeAllModals(true);
      return;
    }
    if (currentView !== 'portal') {
      ArcadiaAudio.back();
      navigate('portal', false);
    }
  }

  // ----------------------- RENDER HUBS (GAMES & SMART TV) --------------------
  function renderHub(hub) {
    const container = document.getElementById(hub === 'games' ? 'games-rows' : 'tv-rows');
    if (!container) return;

    const apps = getInstalledAppsByHub(hub);
    const grouped = {};
    for (const app of apps) {
      const cat = app.category || 'Meus Aplicativos';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(app);
    }

    let html = '';
    let isFirstCard = true;

    for (const [category, list] of Object.entries(grouped)) {
      html += `
        <section class="hub-row">
          <div class="row-header">
            <h3 class="row-title">${escapeHtml(category)}</h3>
            <span class="row-count">${list.length} ${list.length === 1 ? 'item' : 'itens'}</span>
          </div>
          <div class="app-grid">
            ${list.map((app) => {
              const defAttr = isFirstCard ? 'data-default-focus="true"' : '';
              isFirstCard = false;
              const isNativeReady = app.actionType === 'android-native' && ArcadiaBridge.isAppInstalledOnAndroid(app);
              const badgeText = isNativeReady ? '✓ APK PRONTO' : (app.badge || 'APP');
              const badgeClass = isNativeReady ? 'app-badge badge-ready' : 'app-badge';

              return `
                <button
                  type="button"
                  class="app-card"
                  data-focusable="true"
                  ${defAttr}
                  data-app-id="${escapeHtml(app.id)}"
                  style="--card-accent: ${app.accent || '#38bdf8'};"
                >
                  <div class="app-tile" style="background: ${app.color};">
                    <span class="${badgeClass}">${escapeHtml(badgeText)}</span>
                    <span class="app-monogram">${escapeHtml(app.iconText || app.name.slice(0, 4).toUpperCase())}</span>
                  </div>
                  <div class="app-meta">
                    <div class="app-name">${escapeHtml(app.name)}</div>
                    <div class="app-sub">${escapeHtml(app.subtitle || '')}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      `;
    }

    html += `
      <section class="hub-row">
        <div class="store-cta-row">
          <button type="button" class="store-banner-btn" data-focusable="true" onclick="ArcadiaApp.openStoreModal('${hub}')">
            <div class="store-banner-icon">🏪</div>
            <div class="store-banner-text">
              <strong>Gerenciador &amp; Loja de APKs Arcadia</strong>
              <span>Adicione apps do catálogo, instale arquivos .APK do PC ou abra a Google Play Store / Aurora Store nativa</span>
            </div>
            <span class="store-banner-action">Abrir Loja</span>
          </button>
        </div>
      </section>
    `;

    container.innerHTML = html;

    container.querySelectorAll('.app-card').forEach((card) => {
      card.addEventListener('click', () => {
        const app = getAllApps().find((a) => a.id === card.dataset.appId);
        if (app) launchApp(app);
      });
    });
  }

  // ----------------------- APP LAUNCHER ENGINE -------------------------------
  async function launchApp(app) {
    ArcadiaAudio.select();

    if (app.actionType === 'builtin-arcade') {
      openArcadeModal();
      return;
    }

    if (app.actionType === 'builtin-player') {
      openPlayerModal();
      return;
    }

    // 100% NATIVE ANDROID APK EXECUTION (ZERO WEBSITE REDIRECTS!)
    if (app.actionType === 'android-native') {
      const bridgeState = await ArcadiaBridge.checkStatus();
      if (!bridgeState.online || !bridgeState.androidConnected) {
        openAndroidModal(app);
        return;
      }

      const isAlreadyInstalled = ArcadiaBridge.isAppInstalledOnAndroid(app);
      if (!isAlreadyInstalled && app.autoApkSource) {
        showToast(`⬇️ Baixando e instalando APK nativo de ${app.name} via ADB...`, 12000);
      } else {
        showToast(`🤖 Abrindo aplicativo Android nativo: ${app.name}...`);
      }

      try {
        const res = await ArcadiaBridge.launchAndroidApp(app);
        if (res.ok) {
          if (res.action === 'installed_and_launched') {
            showToast(`✅ APK ${app.name} instalado e aberto no Android!`);
            renderHub('tv');
          } else if (res.action === 'opened_native_store') {
            showToast(`🏪 Abrindo ${app.name} direto na Loja Android nativa para instalar!`);
          } else {
            showToast(`📺 ${app.name} aberto em janela Android nativa!`);
          }
        } else {
          openAndroidModal(app, res.error || 'Não foi possível iniciar o pacote Android.');
        }
      } catch (_) {
        openAndroidModal(app, 'Falha de comunicação com o Arcadia Bridge local.');
      }
      return;
    }

    if (app.actionType === 'protocol') {
      if (app.id === 'steam-bpm') {
        const launchedViaBridge = await ArcadiaBridge.launchSteamNative();
        if (launchedViaBridge) {
          showToast('🚀 Abrindo Steam Big Picture nativo...');
          return;
        }
      }
      showToast(`🚀 Iniciando ${app.name} no seu computador...`);
      const a = document.createElement('a');
      a.href = app.url;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 300);
      return;
    }

    // Cloud Gaming Web Services (Xbox Cloud / GeForce NOW)
    showToast(`☁️ Abrindo ${app.name}...`);
    const win = window.open(app.url, '_blank', 'noopener,noreferrer');
    if (!win) {
      window.location.assign(app.url);
    }
  }

  function quickLaunchSteam() {
    const steam = ARCADIA_CATALOG.find((a) => a.id === 'steam-bpm');
    if (steam) launchApp(steam);
  }

  function quickOpenPlayStore() {
    const play = ARCADIA_CATALOG.find((a) => a.id === 'play-store-native');
    if (play) launchApp(play);
  }

  // ----------------- NATIVE ANDROID ENGINE SETUP MODAL -----------------------
  function updateBridgeTopbarUI(st) {
    const btn = document.getElementById('android-bridge-btn');
    const txt = document.getElementById('android-bridge-text');
    if (!btn || !txt) return;

    btn.classList.remove('bridge-ready', 'bridge-warn');
    if (st.online && st.androidConnected) {
      btn.classList.add('bridge-ready');
      txt.textContent = 'Android Nativo: Ativo';
    } else if (st.online) {
      btn.classList.add('bridge-warn');
      txt.textContent = 'Android: Conectar ADB';
    } else {
      txt.textContent = 'Ativar Android Nativo';
    }

    if (currentView === 'tv') renderHub('tv');
  }

  function openAndroidModal(pendingApp = null, errorMsg = '') {
    closeAllModals(false);
    const modal = document.getElementById('modal-android');
    if (!modal) return;
    modal.classList.add('open');
    renderAndroidModalContent(pendingApp, errorMsg);
    setTimeout(() => ArcadiaInput.focusFirstInView(), 40);
  }

  function renderAndroidModalContent(pendingApp = null, errorMsg = '') {
    const st = ArcadiaBridge.getState();
    const box = document.getElementById('android-modal-body');
    if (!box) return;

    const psCmd = `irm ${location.origin}/install-windows.ps1 | iex`;

    let statusHtml = '';
    if (st.online && st.androidConnected) {
      statusHtml = `
        <div class="android-status-card ok">
          <div>
            <strong>🟢 Motor Android Nativo Conectado (${escapeHtml(st.device || 'WSA')})</strong>
            <p>${st.installedPackages.size} pacotes Android detectados no seu Windows. Seus apps de TV abrem como APKs nativos sem usar navegador!</p>
          </div>
        </div>
      `;
    } else if (st.online && !st.androidConnected) {
      statusHtml = `
        <div class="android-status-card warn">
          <div>
            <strong>🟡 Arcadia Bridge ativo, aguardando conexão ADB com o Android</strong>
            <p>${escapeHtml(errorMsg || st.hint || 'Abra o Subsistema Windows para Android (WSA), ative "Modo de desenvolvedor" e clique em Conectar abaixo.')}</p>
          </div>
        </div>
      `;
    } else {
      statusHtml = `
        <div class="android-status-card offline">
          <div>
            <strong>⚙️ Ative o Motor Android Nativo neste Windows (1 comando)</strong>
            <p>${pendingApp ? `Para abrir o APK nativo do <b>${escapeHtml(pendingApp.name)}</b> direto na tela (sem ir para sites), ` : ''}rode o instalador abaixo uma única vez no <b>PowerShell (Administrador)</b> do seu Windows:</p>
          </div>
        </div>
      `;
    }

    box.innerHTML = `
      ${statusHtml}

      <div class="ps-command-box">
        <div class="ps-label">Comando Único no PowerShell (Instala ADB + WSA Google Play Store + Arcadia Bridge):</div>
        <div class="ps-code-row">
          <code id="ps-install-cmd">${escapeHtml(psCmd)}</code>
          <button type="button" class="btn-primary-glow" data-default-focus="true" data-focusable="true" id="btn-copy-ps">
            📋 Copiar Comando
          </button>
        </div>
      </div>

      <div class="android-tools-grid">
        <div class="android-tool-card">
          <h4>🔌 Conectar ao Motor Android (WSA / Emulador)</h4>
          <p>Porta padrão WSA: <code>127.0.0.1:58526</code> • BlueStacks/LDPlayer: <code>127.0.0.1:5555</code></p>
          <div class="player-url-form" style="margin-top: 0.65rem;">
            <input type="text" id="adb-endpoint-input" data-focusable="true" value="${escapeHtml(st.device || '127.0.0.1:58526')}" placeholder="127.0.0.1:58526" />
            <button type="button" class="btn-purple-glow" data-focusable="true" id="btn-adb-connect">
              Conectar ADB
            </button>
          </div>
        </div>

        <div class="android-tool-card">
          <h4>📦 Instalar qualquer arquivo .APK do PC</h4>
          <p>Envie qualquer APK de Android TV baixado no Windows direto para o sistema Android via ADB.</p>
          <div style="margin-top: 0.65rem; display: flex; gap: 0.6rem; flex-wrap: wrap;">
            <button type="button" class="btn-secondary-glass" data-focusable="true" id="btn-pick-apk">
              📂 Escolher Arquivo .APK
            </button>
            <button type="button" class="btn-secondary-glass" data-focusable="true" id="btn-open-native-play">
              🏪 Abrir Play Store Nativa
            </button>
            <input type="file" id="apk-file-input" accept=".apk" hidden />
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-copy-ps')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(psCmd);
      ArcadiaAudio.select();
      showToast('📋 Comando copiado! Cole no PowerShell (Admin) do Windows.');
    });

    document.getElementById('btn-adb-connect')?.addEventListener('click', async () => {
      const ep = document.getElementById('adb-endpoint-input')?.value.trim();
      ArcadiaAudio.select();
      showToast('🔌 Conectando ao motor Android via ADB...');
      try {
        const res = await ArcadiaBridge.connectAndroid(ep);
        if (res.ok) {
          showToast(`✅ Conectado ao Android (${res.device})!`);
          renderAndroidModalContent();
        } else {
          showToast(`⚠️ ${res.error || 'Não foi possível conectar ao ADB.'}`);
        }
      } catch (_) {
        showToast('⚠️ Arcadia Bridge ainda não está rodando neste PC. Execute o comando PowerShell acima.');
      }
    });

    document.getElementById('btn-pick-apk')?.addEventListener('click', () => {
      if (!ArcadiaBridge.getState().online) {
        showToast('⚠️ Rode primeiro o comando PowerShell acima para ativar o Bridge.');
        return;
      }
      document.getElementById('apk-file-input')?.click();
    });

    document.getElementById('apk-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      showToast(`📦 Instalando ${file.name} via ADB... Aguarde.`, 15000);
      try {
        const res = await ArcadiaBridge.uploadAndInstallApk(file);
        if (res.ok) {
          ArcadiaAudio.select();
          showToast(`✅ ${file.name} instalado com sucesso no Android!`);
          renderAndroidModalContent();
        } else {
          showToast(`❌ Erro ao instalar APK: ${res.output || res.error}`);
        }
      } catch (_) {
        showToast('❌ Falha ao enviar APK para o Arcadia Bridge.');
      }
    });

    document.getElementById('btn-open-native-play')?.addEventListener('click', () => {
      quickOpenPlayStore();
    });
  }

  // ----------------------- ARCADIA APP STORE MODAL ---------------------------
  function openStoreModal(initialFilter = 'all') {
    closeAllModals(false);
    ArcadiaAudio.select();
    storeFilter = initialFilter;
    const modal = document.getElementById('modal-store');
    if (!modal) return;
    modal.classList.add('open');
    renderStoreList();
    setTimeout(() => ArcadiaInput.focusFirstInView(), 40);
  }

  function setStoreFilter(filter) {
    storeFilter = filter;
    ArcadiaAudio.tab();
    renderStoreList();
    setTimeout(() => {
      const activeBtn = document.querySelector(`#store-tabs [data-filter="${filter}"]`);
      if (activeBtn) ArcadiaInput.setFocus(activeBtn, false);
    }, 20);
  }

  function toggleInstallApp(appId) {
    const customApps = getCustomApps();
    const isCustom = customApps.some((a) => a.id === appId);

    if (isCustom) {
      saveCustomApps(customApps.filter((a) => a.id !== appId));
      ArcadiaAudio.back();
      showToast('🗑️ Atalho personalizado removido');
    } else {
      const installed = getInstalledIds();
      const idx = installed.indexOf(appId);
      const target = ARCADIA_CATALOG.find((a) => a.id === appId);
      if (idx >= 0) {
        installed.splice(idx, 1);
        saveInstalledIds(installed);
        ArcadiaAudio.back();
        showToast(`Removido da tela inicial: ${target?.name || appId}`);
      } else {
        installed.push(appId);
        saveInstalledIds(installed);
        ArcadiaAudio.select();
        showToast(`✅ Adicionado à tela inicial: ${target?.name || appId}`);
      }
    }

    renderStoreList();
    if (currentView === 'games') renderHub('games');
    if (currentView === 'tv') renderHub('tv');
  }

  function renderStoreList() {
    const tabsEl = document.getElementById('store-tabs');
    const bodyEl = document.getElementById('store-body');
    if (!tabsEl || !bodyEl) return;

    tabsEl.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === storeFilter);
    });

    if (storeFilter === 'custom') {
      bodyEl.innerHTML = `
        <form id="custom-app-form" class="custom-app-form">
          <div class="form-row">
            <label>Nome do Aplicativo Android ou Jogo</label>
            <input type="text" id="cust-name" data-focusable="true" placeholder="Ex: IPTV Smarters, TiviMate, Elden Ring..." required />
          </div>
          <div class="form-row">
            <label>Pacote Android (ex: com.iptv.app) ou Protocolo PC (ex: steam://rungameid/1245620)</label>
            <input type="text" id="cust-target" data-focusable="true" placeholder="Ex: org.jellyfin.androidtv ou steam://open/bigpicture" required />
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label>Onde Exibir</label>
              <select id="cust-hub" data-focusable="true">
                <option value="tv">📺 Smart TV (APK Android Nativo)</option>
                <option value="games">🎮 Jogos (Console PC)</option>
              </select>
            </div>
            <div class="form-row">
              <label>Sigla do Ícone (até 6 letras)</label>
              <input type="text" id="cust-icon" data-focusable="true" maxlength="6" placeholder="Ex: IPTV" />
            </div>
          </div>
          <button type="submit" class="btn-primary-glow" data-focusable="true">
            ➕ Salvar Atalho Nativo no Arcadia
          </button>
        </form>
      `;

      document.getElementById('custom-app-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('cust-name').value.trim();
        const rawTarget = document.getElementById('cust-target').value.trim();
        const hub = document.getElementById('cust-hub').value;
        const iconText = (document.getElementById('cust-icon').value.trim() || name.slice(0, 5)).toUpperCase();
        if (!name || !rawTarget) return;

        const isAndroidPkg = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(rawTarget) && !rawTarget.includes('/');
        const isProto = /^[a-zA-Z0-9+.-]+:\/\//.test(rawTarget) && !/^https?:\/\//i.test(rawTarget);

        const customList = getCustomApps();
        customList.push({
          id: `custom-${Date.now()}`,
          isCustom: true,
          hub,
          category: 'Meus Aplicativos Personalizados',
          name,
          subtitle: isAndroidPkg ? `APK Android: ${rawTarget}` : rawTarget.slice(0, 42),
          badge: isAndroidPkg ? 'APK ANDROID' : (isProto ? 'PC LOCAL' : 'CUSTOM'),
          color: hub === 'games'
            ? 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 60%, #00d2ff 100%)'
            : 'linear-gradient(135deg, #4a044e 0%, #7e22ce 60%, #c084fc 100%)',
          accent: hub === 'games' ? '#00d2ff' : '#c084fc',
          iconText,
          actionType: isAndroidPkg ? 'android-native' : (isProto ? 'protocol' : 'external'),
          packages: isAndroidPkg ? [rawTarget] : undefined,
          url: isAndroidPkg ? undefined : (rawTarget.includes('://') ? rawTarget : `https://${rawTarget}`)
        });

        saveCustomApps(customList);
        ArcadiaAudio.select();
        showToast(`✅ ${name} adicionado ao Arcadia!`);
        if (currentView === hub) renderHub(hub);
        setStoreFilter(hub);
      });
      return;
    }

    const installedSet = new Set(getInstalledIds());
    const list = getAllApps().filter((app) => storeFilter === 'all' || app.hub === storeFilter);

    bodyEl.innerHTML = `
      <div style="display: flex; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 1rem;">
        <button type="button" class="btn-purple-glow" data-focusable="true" onclick="ArcadiaApp.quickOpenPlayStore()">
          🏪 Abrir Google Play Store Nativa
        </button>
        <button type="button" class="btn-secondary-glass" data-focusable="true" onclick="ArcadiaApp.openAndroidModal()">
          📦 Instalar Arquivo .APK do PC
        </button>
      </div>
      <div class="store-grid">
        ${list.map((app) => {
          const isPinned = installedSet.has(app.id) || app.isCustom;
          return `
            <div class="store-item">
              <div class="store-item-tile" style="background: ${app.color};">
                <span>${escapeHtml(app.iconText || app.name.slice(0, 4))}</span>
              </div>
              <div class="store-item-info">
                <div class="store-item-title">
                  ${escapeHtml(app.name)}
                  <span class="store-hub-tag ${app.hub}">${app.actionType === 'android-native' ? '🤖 APK' : '🎮 PC'}</span>
                </div>
                <div class="store-item-desc">${escapeHtml(app.subtitle || '')}</div>
              </div>
              <div class="store-item-actions">
                <button
                  type="button"
                  class="store-action-btn ${isPinned ? 'installed' : 'install'}"
                  data-focusable="true"
                  data-toggle-id="${escapeHtml(app.id)}"
                >
                  ${isPinned ? '✓ Na Tela' : '+ Fixar'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    bodyEl.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      btn.addEventListener('click', () => toggleInstallApp(btn.dataset.toggleId));
    });
  }

  // ----------------------- BUILT-IN PLAYER & ARCADE MODALS -------------------
  function openPlayerModal() {
    closeAllModals(false);
    const modal = document.getElementById('modal-player');
    if (!modal) return;
    modal.classList.add('open');
    ArcadiaPlayer.stopCinema();
    setTimeout(() => ArcadiaInput.focusFirstInView(), 40);
  }

  function openArcadeModal() {
    closeAllModals(false);
    const modal = document.getElementById('modal-arcade');
    if (!modal) return;
    modal.classList.add('open');
    ArcadiaPlayer.startArcade();
    setTimeout(() => ArcadiaInput.focusFirstInView(), 40);
  }

  function closeAllModals(refocus = true) {
    ArcadiaPlayer.stopArcade();
    ArcadiaPlayer.stopCinema();
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
    if (refocus) {
      setTimeout(() => ArcadiaInput.focusFirstInView(), 30);
    }
  }

  // ----------------------- FULLSCREEN, SOUND, CLOCK & PWA --------------------
  function toggleFullscreen() {
    ArcadiaAudio.select();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function toggleSound() {
    const on = ArcadiaAudio.toggle();
    const btn = document.getElementById('btn-sound');
    if (btn) btn.textContent = on ? '🔊' : '🔇';
    showToast(on ? '🔊 Efeitos sonoros ativados' : '🔇 Efeitos sonoros silenciados');
  }

  function showToast(msg, durationMs = 3200) {
    const el = document.getElementById('arcadia-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), durationMs);
  }

  function updateClock() {
    const el = document.getElementById('live-clock');
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function initPWA() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const installBtn = document.getElementById('btn-install-pwa');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });

    installBtn?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      ArcadiaAudio.select();
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }

  function initPlayerControls() {
    document.getElementById('player-url-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = document.getElementById('player-url-input')?.value.trim();
      if (!val) return;
      ArcadiaAudio.select();
      if (!ArcadiaPlayer.loadYouTube(val)) {
        ArcadiaPlayer.loadDirectVideo(val, 'Stream de Vídeo');
      }
    });

    document.getElementById('player-file-btn')?.addEventListener('click', () => {
      document.getElementById('player-file-input')?.click();
    });

    document.getElementById('player-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const blobUrl = URL.createObjectURL(file);
      ArcadiaAudio.select();
      ArcadiaPlayer.loadDirectVideo(blobUrl, file.name);
      showToast(`🎬 Reproduzindo: ${file.name}`);
    });

    document.querySelectorAll('[data-yt-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ArcadiaAudio.select();
        ArcadiaPlayer.loadYouTube(btn.dataset.ytPreset);
      });
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function init() {
    updateClock();
    setInterval(updateClock, 15000);

    const soundBtn = document.getElementById('btn-sound');
    if (soundBtn) soundBtn.textContent = ArcadiaAudio.isEnabled() ? '🔊' : '🔇';

    ArcadiaBridge.onChange(updateBridgeTopbarUI);
    ArcadiaBridge.startPolling();

    initPWA();
    initPlayerControls();
    renderHub('games');
    renderHub('tv');
    ArcadiaInput.init();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate,
    handleBack,
    quickLaunchSteam,
    quickOpenPlayStore,
    openAndroidModal,
    openStoreModal,
    setStoreFilter,
    openPlayerModal,
    openArcadeModal,
    closeAllModals,
    toggleFullscreen,
    toggleSound,
    showToast
  };
})();

window.ArcadiaApp = ArcadiaApp;
