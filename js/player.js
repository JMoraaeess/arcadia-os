// ============================================================================
// Arcadia OS Web — Built-in Cinema Player & Neon Arcade Engine
// ============================================================================

const ArcadiaPlayer = (() => {
  let arcadeAnimId = null;
  let arcadeRunning = false;
  let paddleInput = 0; // -1 up, 1 down

  // ----------------------- CINEMA VIDEO / YOUTUBE PLAYER ---------------------
  function parseYouTubeId(input) {
    if (!input) return null;
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
  }

  function loadYouTube(urlOrId) {
    const id = parseYouTubeId(urlOrId);
    const frameWrap = document.getElementById('player-stage');
    if (!frameWrap) return false;
    if (!id) return false;
    frameWrap.innerHTML = `
      <iframe
        src="https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1"
        class="player-iframe"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowfullscreen
      ></iframe>
    `;
    return true;
  }

  function loadDirectVideo(srcUrl, titleText = 'Vídeo em Reprodução') {
    const frameWrap = document.getElementById('player-stage');
    if (!frameWrap) return;
    frameWrap.innerHTML = `
      <video id="arcadia-html5-video" class="player-video" src="${srcUrl}" controls autoplay></video>
    `;
    const label = document.getElementById('player-now-playing');
    if (label) label.textContent = titleText;
  }

  function stopCinema() {
    const frameWrap = document.getElementById('player-stage');
    if (frameWrap) {
      frameWrap.innerHTML = `
        <div class="player-empty">
          <div class="player-empty-icon">🎬</div>
          <h3>Arcadia Cinema Player</h3>
          <p>Escolha um canal rápido acima, cole um link do YouTube / MP4 ou abra um arquivo de vídeo do seu PC.</p>
        </div>
      `;
    }
  }

  // ----------------------- BUILT-IN NEON PONG ARCADE -------------------------
  function startArcade() {
    const canvas = document.getElementById('arcade-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    stopArcade();
    arcadeRunning = true;

    const W = canvas.width;
    const H = canvas.height;

    const state = {
      playerY: H / 2 - 48,
      aiY: H / 2 - 48,
      paddleH: 96,
      paddleW: 14,
      ballX: W / 2,
      ballY: H / 2,
      vx: 6.5,
      vy: 4.2,
      pScore: 0,
      aiScore: 0,
      particles: []
    };

    function spawnParticles(x, y, color) {
      for (let i = 0; i < 14; i++) {
        state.particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 7,
          vy: (Math.random() - 0.5) * 7,
          life: 1,
          color
        });
      }
    }

    function resetBall(dir = 1) {
      state.ballX = W / 2;
      state.ballY = H / 2;
      state.vx = 6.5 * dir;
      state.vy = (Math.random() * 6 - 3) || 3.5;
    }

    function pollArcadeGamepad() {
      const gps = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const gp of gps) {
        if (!gp) continue;
        const axisY = gp.axes[1] || 0;
        const axisX = gp.axes[0] || 0;
        if (gp.buttons[12]?.pressed || axisY < -0.3 || axisX < -0.4) return -1;
        if (gp.buttons[13]?.pressed || axisY > 0.3 || axisX > 0.4) return 1;
      }
      return 0;
    }

    function onKeyDown(e) {
      if (!arcadeRunning) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        paddleInput = -1;
        e.preventDefault();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        paddleInput = 1;
        e.preventDefault();
      }
    }

    function onKeyUp(e) {
      if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(e.key)) {
        paddleInput = 0;
      }
    }

    function onMouseMove(e) {
      if (!arcadeRunning) return;
      const rect = canvas.getBoundingClientRect();
      const scaleY = H / rect.height;
      state.playerY = Math.max(12, Math.min(H - state.paddleH - 12, (e.clientY - rect.top) * scaleY - state.paddleH / 2));
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);

    canvas._cleanup = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
    };

    function loop() {
      if (!arcadeRunning) return;

      const gpDir = pollArcadeGamepad();
      const dir = gpDir !== 0 ? gpDir : paddleInput;
      if (dir !== 0) {
        state.playerY = Math.max(12, Math.min(H - state.paddleH - 12, state.playerY + dir * 8.5));
      }

      // Adaptive AI
      const aiCenter = state.aiY + state.paddleH / 2;
      if (aiCenter < state.ballY - 14) state.aiY += 5.4;
      else if (aiCenter > state.ballY + 14) state.aiY -= 5.4;
      state.aiY = Math.max(12, Math.min(H - state.paddleH - 12, state.aiY));

      // Ball physics
      state.ballX += state.vx;
      state.ballY += state.vy;

      if (state.ballY <= 12 || state.ballY >= H - 12) {
        state.vy *= -1;
        ArcadiaAudio.nav();
      }

      // Left paddle collision (Player - Cyan)
      if (
        state.ballX - 10 <= 38 + state.paddleW &&
        state.ballX - 10 >= 28 &&
        state.ballY >= state.playerY - 6 &&
        state.ballY <= state.playerY + state.paddleH + 6 &&
        state.vx < 0
      ) {
        state.vx = Math.min(13, Math.abs(state.vx) * 1.05);
        const hitPos = (state.ballY - (state.playerY + state.paddleH / 2)) / (state.paddleH / 2);
        state.vy = hitPos * 7.2;
        spawnParticles(state.ballX, state.ballY, '#00d2ff');
        ArcadiaAudio.nav();
      }

      // Right paddle collision (CPU - Purple)
      if (
        state.ballX + 10 >= W - 38 - state.paddleW &&
        state.ballX + 10 <= W - 28 &&
        state.ballY >= state.aiY - 6 &&
        state.ballY <= state.aiY + state.paddleH + 6 &&
        state.vx > 0
      ) {
        state.vx = -Math.min(13, Math.abs(state.vx) * 1.05);
        const hitPos = (state.ballY - (state.aiY + state.paddleH / 2)) / (state.paddleH / 2);
        state.vy = hitPos * 7.2;
        spawnParticles(state.ballX, state.ballY, '#a855f7');
        ArcadiaAudio.nav();
      }

      // Score
      if (state.ballX < 0) {
        state.aiScore++;
        ArcadiaAudio.back();
        resetBall(1);
      } else if (state.ballX > W) {
        state.pScore++;
        ArcadiaAudio.select();
        resetBall(-1);
      }

      // Render
      ctx.fillStyle = '#060912';
      ctx.fillRect(0, 0, W, H);

      // Center net
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 14]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 16);
      ctx.lineTo(W / 2, H - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      // Scoreboard
      ctx.font = '800 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0, 210, 255, 0.35)';
      ctx.fillText(String(state.pScore), W / 2 - 80, 64);
      ctx.fillStyle = 'rgba(168, 85, 247, 0.35)';
      ctx.fillText(String(state.aiScore), W / 2 + 80, 64);

      // Player Paddle (Cyan)
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#00d2ff';
      ctx.fillStyle = '#00d2ff';
      ctx.beginPath();
      ctx.roundRect(36, state.playerY, state.paddleW, state.paddleH, 7);
      ctx.fill();

      // AI Paddle (Purple)
      ctx.shadowColor = '#a855f7';
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.roundRect(W - 36 - state.paddleW, state.aiY, state.paddleW, state.paddleH, 7);
      ctx.fill();

      // Ball
      ctx.shadowColor = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(state.ballX, state.ballY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Particles
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.04;
        if (p.life <= 0) {
          state.particles.splice(i, 1);
        } else {
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, 4, 4);
          ctx.globalAlpha = 1;
        }
      }

      arcadeAnimId = requestAnimationFrame(loop);
    }

    arcadeAnimId = requestAnimationFrame(loop);
  }

  function stopArcade() {
    arcadeRunning = false;
    if (arcadeAnimId) {
      cancelAnimationFrame(arcadeAnimId);
      arcadeAnimId = null;
    }
    const canvas = document.getElementById('arcade-canvas');
    if (canvas && canvas._cleanup) {
      canvas._cleanup();
      canvas._cleanup = null;
    }
  }

  return {
    loadYouTube,
    loadDirectVideo,
    stopCinema,
    startArcade,
    stopArcade,
    isArcadeRunning: () => arcadeRunning
  };
})();
