// ============================================================================
// Arcadia OS Web — 2D Spatial Navigation Engine (Gamepad + TV Remote + Mouse)
// ============================================================================

const ArcadiaInput = (() => {
  let focusedEl = null;
  let lastDirTime = 0;
  let lastBtnState = {};

  function getActiveScope() {
    // If a modal is open, trap navigation inside that modal
    const openModal = document.querySelector('.modal-backdrop.open');
    if (openModal) return openModal;
    // Otherwise scope to active view + topbar
    const activeView = document.querySelector('.view-section.active');
    return activeView || document.body;
  }

  function getFocusables() {
    const openModal = document.querySelector('.modal-backdrop.open');
    if (openModal) {
      return Array.from(openModal.querySelectorAll('[data-focusable]:not([disabled])'))
        .filter((el) => el.offsetParent !== null);
    }
    const topbarItems = Array.from(document.querySelectorAll('#topbar [data-focusable]:not([disabled])'));
    const activeView = document.querySelector('.view-section.active');
    const viewItems = activeView
      ? Array.from(activeView.querySelectorAll('[data-focusable]:not([disabled])'))
      : [];
    return [...topbarItems, ...viewItems].filter((el) => el.offsetParent !== null);
  }

  function setFocus(el, playSound = false) {
    if (!el) return;
    if (focusedEl && focusedEl !== el) {
      focusedEl.classList.remove('focused');
    }
    focusedEl = el;
    focusedEl.classList.add('focused');
    focusedEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    if (playSound) ArcadiaAudio.nav();
  }

  function focusFirstInView() {
    const openModal = document.querySelector('.modal-backdrop.open');
    if (openModal) {
      const firstModalItem = openModal.querySelector('[data-default-focus], [data-focusable]');
      if (firstModalItem) setFocus(firstModalItem, false);
      return;
    }
    const activeView = document.querySelector('.view-section.active');
    if (!activeView) return;
    const preferred = activeView.querySelector('[data-default-focus]') || activeView.querySelector('[data-focusable]');
    if (preferred) setFocus(preferred, false);
  }

  function moveFocus(direction) {
    // Do not steal Up/Down keys when playing the built-in Pong arcade game
    if (ArcadiaPlayer.isArcadeRunning() && (direction === 'up' || direction === 'down')) {
      return;
    }

    const candidates = getFocusables();
    if (!candidates.length) return;

    if (!focusedEl || !candidates.includes(focusedEl)) {
      setFocus(candidates[0], true);
      return;
    }

    const curRect = focusedEl.getBoundingClientRect();
    const curCx = curRect.left + curRect.width / 2;
    const curCy = curRect.top + curRect.height / 2;

    let bestEl = null;
    let bestScore = Infinity;

    for (const el of candidates) {
      if (el === focusedEl) continue;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - curCx;
      const dy = cy - curCy;

      let valid = false;
      let primaryDist = 0;
      let orthoDist = 0;

      if (direction === 'left' && dx < -12) {
        valid = true;
        primaryDist = Math.abs(dx);
        orthoDist = Math.abs(dy);
      } else if (direction === 'right' && dx > 12) {
        valid = true;
        primaryDist = Math.abs(dx);
        orthoDist = Math.abs(dy);
      } else if (direction === 'up' && dy < -12) {
        valid = true;
        primaryDist = Math.abs(dy);
        orthoDist = Math.abs(dx);
      } else if (direction === 'down' && dy > 12) {
        valid = true;
        primaryDist = Math.abs(dy);
        orthoDist = Math.abs(dx);
      }

      if (!valid) continue;

      // Weight orthogonal distance higher so grid movement prefers aligned rows/columns
      const score = primaryDist + orthoDist * 2.45;
      if (score < bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    if (bestEl) {
      setFocus(bestEl, true);
    }
  }

  function triggerFocused() {
    if (!focusedEl || focusedEl.offsetParent === null) {
      focusFirstInView();
      return;
    }
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(focusedEl.tagName)) {
      focusedEl.focus();
      return;
    }
    focusedEl.click();
  }

  function triggerBack() {
    if (window.ArcadiaApp) {
      window.ArcadiaApp.handleBack();
    }
  }

  // ----------------------- KEYBOARD & TV REMOTE ------------------------------
  function initKeyboard() {
    window.addEventListener('keydown', (e) => {
      const activeTag = document.activeElement?.tagName;
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag);

      if (isTyping) {
        if (e.key === 'Escape') {
          document.activeElement.blur();
          e.preventDefault();
        }
        return;
      }

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          moveFocus('left');
          break;
        case 'ArrowRight':
          e.preventDefault();
          moveFocus('right');
          break;
        case 'ArrowUp':
          if (!ArcadiaPlayer.isArcadeRunning()) {
            e.preventDefault();
            moveFocus('up');
          }
          break;
        case 'ArrowDown':
          if (!ArcadiaPlayer.isArcadeRunning()) {
            e.preventDefault();
            moveFocus('down');
          }
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          triggerFocused();
          break;
        case 'Escape':
        case 'Backspace':
        case 'BrowserBack':
          e.preventDefault();
          triggerBack();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          window.ArcadiaApp?.toggleFullscreen();
          break;
      }
    });

    // Sync mouse hover with spatial focus ring
    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[data-focusable]');
      if (target && target !== focusedEl) {
        setFocus(target, false);
      }
    });
  }

  // ----------------------- HTML5 GAMEPAD POLLING -----------------------------
  function updateGamepadIndicator(gp) {
    const pill = document.getElementById('gamepad-status');
    const text = document.getElementById('gamepad-status-text');
    if (!pill || !text) return;
    if (gp) {
      pill.classList.add('connected');
      const shortName = gp.id.split('(')[0].trim().slice(0, 24) || 'Gamepad Ativo';
      text.textContent = shortName;
    } else {
      pill.classList.remove('connected');
      text.textContent = 'Controle / Teclado';
    }
  }

  function initGamepad() {
    window.addEventListener('gamepadconnected', (e) => {
      updateGamepadIndicator(e.gamepad);
      ArcadiaAudio.connect();
      window.ArcadiaApp?.showToast(`🎮 Controle conectado: ${e.gamepad.id.split('(')[0].trim()}`);
    });

    window.addEventListener('gamepaddisconnected', () => {
      const gps = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      updateGamepadIndicator(gps[0] || null);
    });

    function poll() {
      const gps = navigator.getGamepads ? navigator.getGamepads() : [];
      const now = performance.now();

      for (const gp of gps) {
        if (!gp) continue;

        const axisX = gp.axes[0] || 0;
        const axisY = gp.axes[1] || 0;
        const up = gp.buttons[12]?.pressed || axisY < -0.55;
        const down = gp.buttons[13]?.pressed || axisY > 0.55;
        const left = gp.buttons[14]?.pressed || axisX < -0.55;
        const right = gp.buttons[15]?.pressed || axisX > 0.55;

        if ((up || down || left || right) && now - lastDirTime > 185) {
          lastDirTime = now;
          if (left) moveFocus('left');
          else if (right) moveFocus('right');
          else if (up) moveFocus('up');
          else if (down) moveFocus('down');
        } else if (!up && !down && !left && !right) {
          // Reset cooldown immediately on release for snappy fast tapping
          if (now - lastDirTime > 70) lastDirTime = 0;
        }

        const btnMap = {
          a: gp.buttons[0]?.pressed,
          b: gp.buttons[1]?.pressed,
          x: gp.buttons[2]?.pressed,
          y: gp.buttons[3]?.pressed,
          lb: gp.buttons[4]?.pressed,
          rb: gp.buttons[5]?.pressed
        };

        if (btnMap.a && !lastBtnState.a) triggerFocused();
        if (btnMap.b && !lastBtnState.b) triggerBack();
        if (btnMap.x && !lastBtnState.x) window.ArcadiaApp?.openStoreModal();
        if (btnMap.y && !lastBtnState.y) window.ArcadiaApp?.toggleFullscreen();
        if (btnMap.lb && !lastBtnState.lb) window.ArcadiaApp?.navigate('games');
        if (btnMap.rb && !lastBtnState.rb) window.ArcadiaApp?.navigate('tv');

        lastBtnState = btnMap;
        break; // Use primary active controller
      }

      requestAnimationFrame(poll);
    }

    requestAnimationFrame(poll);
  }

  function init() {
    initKeyboard();
    initGamepad();
    focusFirstInView();
  }

  return {
    init,
    setFocus,
    focusFirstInView,
    moveFocus
  };
})();
