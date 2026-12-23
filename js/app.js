// ============================================================================
// Arcadia OS Web — Core Application Controller, Store & PWA Manager
// ============================================================================

const ArcadiaApp = (() => {
  const STORAGE_INSTALLED = 'arcadia_installed_ids_v1';
  const STORAGE_CUSTOM = 'arcadia_custom_apps_v1';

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
                    <span class="app-badge">${escapeHtml(app.badge || 'APP')}</span>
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

    // Store Banner Card at the bottom of every Hub
    html += `
      <section class="hub-row">
        <div class="store-cta-row">
          <button type="button" class="store-banner-btn" data-focusable="true" onclick="ArcadiaApp.openStoreModal('${hub}')">
            <div class="store-banner-icon">🏪</div>
            <div class="store-banner-text">
              <strong>Loja de Aplicativos Arcadia</strong>
              <span>Instalar mais canais, streamings, jogos ou adicionar seus próprios links</span>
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
  function launchApp(app) {
    ArcadiaAudio.select();

    if (app.actionType === 'builtin-arcade') {
      openArcadeModal();
      return;
    }

    if (app.actionType === 'builtin-player') {
      openPlayerModal();
      return;
    }

    if (app.actionType === 'protocol') {
      showToast(`🚀 Iniciando ${app.name} no seu computador...`);
      const a = document.createElement('a');
      a.href = app.url;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 300);
      return;
    }

    // External Web App / Streaming / Cloud Gaming
    showToast(`📺 Abrindo ${app.name}...`);
    const win = window.open(app.url, '_blank', 'noopener,noreferrer');
    if (!win) {
      // Fallback if browser blocked popup from Gamepad polling loop
      window.location.assign(app.url);
    }
  }

  function quickLaunchSteam() {
    const steam = ARCADIA_CATALOG.find((a) => a.id === 'steam-bpm');
    if (steam) launchApp(steam);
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
      const nextCustom = customApps.filter((a) => a.id !== appId);
      saveCustomApps(nextCustom);
      ArcadiaAudio.back();
      showToast('🗑️ Aplicativo personalizado removido');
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
        showToast(`✅ Instalado no Arcadia: ${target?.name || appId}`);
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
            <label>Nome do Aplicativo ou Jogo</label>
            <input type="text" id="cust-name" data-focusable="true" placeholder="Ex: Jellyfin da Sala, IPTV Web, Moonlight..." required />
          </div>
          <div class="form-row">
            <label>URL do Site ou Protocolo do PC</label>
            <input type="text" id="cust-url" data-focusable="true" placeholder="Ex: https://... ou steam://rungameid/1245620" required />
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label>Onde Exibir</label>
              <select id="cust-hub" data-focusable="true">
                <option value="tv">📺 Smart TV</option>
                <option value="games">🎮 Jogos (Console)</option>
              </select>
            </div>
            <div class="form-row">
              <label>Sigla do Ícone (até 6 letras)</label>
              <input type="text" id="cust-icon" data-focusable="true" maxlength="6" placeholder="Ex: IPTV" />
            </div>
          </div>
          <button type="submit" class="btn-primary-glow" data-focusable="true">
            ➕ Salvar e Instalar no Arcadia
          </button>
        </form>
      `;

      document.getElementById('custom-app-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('cust-name').value.trim();
        const rawUrl = document.getElementById('cust-url').value.trim();
        const hub = document.getElementById('cust-hub').value;
        const iconText = (document.getElementById('cust-icon').value.trim() || name.slice(0, 5)).toUpperCase();
        if (!name || !rawUrl) return;

        const isProto = /^[a-zA-Z0-9+.-]+:\/\//.test(rawUrl) && !/^https?:\/\//i.test(rawUrl);
        const finalUrl = (/^[a-zA-Z0-9+.-]+:\/\//.test(rawUrl)) ? rawUrl : `https://${rawUrl}`;

        const customList = getCustomApps();
        customList.push({
          id: `custom-${Date.now()}`,
          isCustom: true,
          hub,
          category: 'Meus Aplicativos Personalizados',
          name,
          subtitle: finalUrl.replace(/^https?:\/\//, '').slice(0, 42),
          badge: isProto ? 'PC LOCAL' : 'CUSTOM',
          color: hub === 'games'
            ? 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 60%, #00d2ff 100%)'
            : 'linear-gradient(135deg, #4a044e 0%, #7e22ce 60%, #c084fc 100%)',
          accent: hub === 'games' ? '#00d2ff' : '#c084fc',
          iconText,
          actionType: isProto ? 'protocol' : 'external',
          url: finalUrl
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
      <div class="store-grid">
        ${list.map((app) => {
          const isInstalled = installedSet.has(app.id) || app.isCustom;
          return `
            <div class="store-item">
              <div class="store-item-tile" style="background: ${app.color};">
                <span>${escapeHtml(app.iconText || app.name.slice(0, 4))}</span>
              </div>
              <div class="store-item-info">
                <div class="store-item-title">
                  ${escapeHtml(app.name)}
                  <span class="store-hub-tag ${app.hub}">${app.hub === 'games' ? '🎮 Jogos' : '📺 TV'}</span>
                </div>
                <div class="store-item-desc">${escapeHtml(app.subtitle || '')}</div>
              </div>
              <div class="store-item-actions">
                <button
                  type="button"
                  class="store-action-btn ${isInstalled ? 'installed' : 'install'}"
                  data-focusable="true"
                  data-toggle-id="${escapeHtml(app.id)}"
                >
                  ${isInstalled ? '✓ Instalado' : '+ Instalar'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    bodyEl.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleId;
        toggleInstallApp(id);
      });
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

  function showToast(msg) {
    const el = document.getElementById('arcadia-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 3000);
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
