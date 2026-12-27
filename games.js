/* CeylonCast Mini Games Arcade — 10 HTML5 games, Fullscreen, Unique Player Name, Leaderboard & Rewarded Ad Continue */
(function () {
  'use strict';

  const BEST_PREFIX = 'ceyloncast_best_';
  const STORAGE_PLAYER = 'ceyloncast_player_name_v1';
  const STORAGE_BOARD = 'ceyloncast_leaderboard_v1';
  const MAX_CONTINUES = 2;

  function getBest(id) {
    try { return Number(localStorage.getItem(BEST_PREFIX + id) || 0) || 0; } catch { return 0; }
  }
  function saveBest(id, score) {
    const prev = getBest(id);
    if (score > prev) {
      try { localStorage.setItem(BEST_PREFIX + id, String(score)); } catch {}
      recordLeaderboardScore(id, score);
      return score;
    }
    return prev;
  }

  /* ---------- Player Name & Unique Leaderboard Store ---------- */
  function normalizeKey(name) {
    return String(name || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  }
  function getPlayerName() {
    try { return (localStorage.getItem(STORAGE_PLAYER) || '').trim(); } catch { return ''; }
  }
  function setPlayerNameLocal(name) {
    try { localStorage.setItem(STORAGE_PLAYER, name.trim()); } catch {}
  }
  function getFirebaseBase() {
    const cfg = (typeof LEADERBOARD_CONFIG !== 'undefined' && LEADERBOARD_CONFIG) || {};
    const url = String(cfg.firebaseUrl || '').trim().replace(/\/+$/, '');
    return /^https:\/\/[^/]+/i.test(url) ? url : '';
  }
  function loadLocalBoard() {
    try { return JSON.parse(localStorage.getItem(STORAGE_BOARD) || '{}') || {}; } catch { return {}; }
  }
  function saveLocalBoard(board) {
    try { localStorage.setItem(STORAGE_BOARD, JSON.stringify(board)); } catch {}
  }

  async function fetchBoard() {
    const fb = getFirebaseBase();
    if (fb) {
      try {
        const res = await fetch(`${fb}/players.json`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            saveLocalBoard(data);
            return { data, isGlobal: true };
          }
          return { data: {}, isGlobal: true };
        }
      } catch {}
    }
    return { data: loadLocalBoard(), isGlobal: false };
  }

  async function registerPlayerNameRemoteOrLocal(rawName) {
    const name = String(rawName || '').trim().replace(/\s+/g, ' ');
    if (name.length < 3 || name.length > 16) {
      return { ok: false, error: 'නම අකුරු 3 - 16 අතර වෙන්න ඕන.' };
    }
    if (!/^[a-zA-Z0-9 _-]+$/.test(name)) {
      return { ok: false, error: 'English letters, numbers, space, _ හෝ - විතරක් දාන්න.' };
    }
    const key = normalizeKey(name);
    if (!key || key.length < 3) {
      return { ok: false, error: 'වලංගු නමක් දාන්න (minimum 3 letters/numbers).' };
    }

    const currentName = getPlayerName();
    const currentKey = normalizeKey(currentName);
    const fb = getFirebaseBase();

    if (fb) {
      try {
        const chk = await fetch(`${fb}/players/${encodeURIComponent(key)}.json`, { cache: 'no-store' });
        if (chk.ok) {
          const existing = await chk.json();
          if (existing && key !== currentKey) {
            return { ok: false, error: `"${name}" නම දැනටමත් වෙන කෙනෙක් අරගෙන! වෙනත් නමක් දාන්න.` };
          }
          const payload = existing || { name, scores: {}, updatedAt: Date.now() };
          payload.name = name;
          payload.updatedAt = Date.now();
          await fetch(`${fb}/players/${encodeURIComponent(key)}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const board = loadLocalBoard();
          board[key] = payload;
          saveLocalBoard(board);
          setPlayerNameLocal(name);
          return { ok: true, name, isGlobal: true };
        }
      } catch {}
    }

    const board = loadLocalBoard();
    if (board[key] && key !== currentKey) {
      return { ok: false, error: `"${name}" නම දැනටමත් අරගෙන! වෙනත් නමක් දාන්න.` };
    }
    const entry = board[key] || { name, scores: {}, updatedAt: Date.now() };
    entry.name = name;
    entry.updatedAt = Date.now();
    // Seed existing local best scores
    GAMES.forEach(g => {
      const b = getBest(g.id);
      if (b > (entry.scores?.[g.id] || 0)) {
        entry.scores = entry.scores || {};
        entry.scores[g.id] = b;
      }
    });
    board[key] = entry;
    saveLocalBoard(board);
    setPlayerNameLocal(name);
    return { ok: true, name, isGlobal: false };
  }

  function recordLeaderboardScore(gameId, score) {
    const name = getPlayerName();
    if (!name) return;
    const key = normalizeKey(name);
    if (!key) return;
    const board = loadLocalBoard();
    const entry = board[key] || { name, scores: {}, updatedAt: Date.now() };
    entry.name = name;
    entry.scores = entry.scores || {};
    if (score > (entry.scores[gameId] || 0)) {
      entry.scores[gameId] = score;
      entry.updatedAt = Date.now();
      board[key] = entry;
      saveLocalBoard(board);
      const fb = getFirebaseBase();
      if (fb) {
        fetch(`${fb}/players/${encodeURIComponent(key)}/scores/${encodeURIComponent(gameId)}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(score)
        }).catch(() => {});
        fetch(`${fb}/players/${encodeURIComponent(key)}/name.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(name)
        }).catch(() => {});
      }
    }
  }

  /* ---------- Small Helpers ---------- */
  function makeCanvas(container, w = 360, h = 400) {
    const wrap = document.createElement('div');
    wrap.className = 'w-full flex flex-col items-center gap-2 select-none';
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = 'game-canvas w-full max-w-[400px] rounded-xl border border-slate-700/80 bg-[#070b14] touch-none shadow-inner';
    wrap.appendChild(canvas);
    container.innerHTML = '';
    container.appendChild(wrap);
    return { wrap, canvas, ctx: canvas.getContext('2d') };
  }

  function makeBtnRow(labels, onPress) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-center gap-2 w-full max-w-[400px]';
    labels.forEach(([txt, val, cls]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls || 'flex-1 py-2.5 rounded-xl bg-surface-800 border border-slate-700 text-white text-sm font-bold active:scale-95 transition';
      b.textContent = txt;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); onPress(val, true); });
      b.addEventListener('pointerup', () => onPress(val, false));
      b.addEventListener('pointerleave', () => onPress(val, false));
      row.appendChild(b);
    });
    return row;
  }

  /* =====================================================
     1. CRICKET CATCH
     ===================================================== */
  function createCricketCatch(container, api) {
    const W = 360, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, lives = 3, spawnTimer = 0, shield = 0;
    let player = { x: W / 2, w: 68, h: 14 };
    let items = [];
    let moveDir = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; lives = 3; items = []; spawnTimer = 0; }
      else { lives = Math.max(lives, 1); items = items.filter(it => it.type !== 'bomb' || it.y < H * 0.55); shield = 90; }
      player.x = W / 2; alive = true;
      api.setScore(score);
    }
    const setPointer = (clientX) => {
      const r = canvas.getBoundingClientRect();
      player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, ((clientX - r.left) / r.width) * W));
    };
    canvas.addEventListener('touchmove', (e) => { if (e.touches[0]) setPointer(e.touches[0].clientX); }, { passive: true });
    canvas.addEventListener('pointerdown', (e) => setPointer(e.clientX));
    canvas.addEventListener('pointermove', (e) => { if (e.buttons) setPointer(e.clientX); });
    const onKey = (e) => { if (e.key === 'ArrowLeft') moveDir = -1; if (e.key === 'ArrowRight') moveDir = 1; };
    const onKeyUp = () => { moveDir = 0; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { moveDir = down ? v : 0; }));

    function tick() {
      raf = requestAnimationFrame(tick);
      if (!alive) return;
      if (moveDir) player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x + moveDir * 6.2));
      if (shield > 0) shield--;
      spawnTimer++;
      if (spawnTimer >= Math.max(20, 46 - Math.floor(score / 8))) {
        spawnTimer = 0;
        const roll = Math.random();
        const type = roll < 0.24 ? 'bomb' : roll < 0.36 ? 'six' : 'ball';
        items.push({ x: 22 + Math.random() * (W - 44), y: -16, vy: 2.7 + Math.min(4.2, score * 0.04) + Math.random(), type });
      }
      ctx.fillStyle = '#07131a'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(16,185,129,0.08)'; ctx.fillRect(W * 0.3, 0, W * 0.4, H);

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; it.y += it.vy;
        const hit = it.y + 12 >= H - 36 && it.y - 12 <= H - 20 && Math.abs(it.x - player.x) <= player.w / 2 + 12;
        if (hit) {
          if (it.type === 'bomb') {
            if (shield <= 0) { lives--; if (lives <= 0) { alive = false; items.splice(i, 1); api.gameOver(score, 'Caught a bomb!'); return; } }
          } else { score += it.type === 'six' ? 6 : 1; api.setScore(score); }
          items.splice(i, 1); continue;
        }
        if (it.y > H + 20) {
          if (it.type !== 'bomb' && shield <= 0) { lives--; if (lives <= 0) { alive = false; api.gameOver(score, 'Dropped the ball!'); return; } }
          items.splice(i, 1); continue;
        }
        ctx.font = '22px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(it.type === 'bomb' ? '💣' : it.type === 'six' ? '⭐' : '🏏', it.x, it.y);
      }
      ctx.fillStyle = shield > 0 && shield % 8 < 4 ? '#38bdf8' : '#f43f5e';
      ctx.beginPath(); ctx.roundRect(player.x - player.w / 2, H - 36, player.w, player.h, 7); ctx.fill();
      ctx.font = '14px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#e2e8f0';
      ctx.fillText('❤️'.repeat(Math.max(0, lives)), 12, 22);
      ctx.textAlign = 'right'; ctx.fillStyle = '#fbbf24'; ctx.fillText('⭐ = +6', W - 12, 22);
    }
    reset(false); tick();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); }
    };
  }

  /* =====================================================
     2. SNAKE CLASSIC
     ===================================================== */
  function createSnake(container, api) {
    const N = 16, CELL = 21, S = N * CELL;
    const { wrap, canvas, ctx } = makeCanvas(container, S, S);
    let snake = [], dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 }, food = { x: 10, y: 8 }, score = 0, alive = true, timer = 0, shield = 0;

    function placeFood() {
      do { food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; }
      while (snake.some(s => s.x === food.x && s.y === food.y));
    }
    function setDir(x, y) { if (x !== -dir.x || y !== -dir.y) nextDir = { x, y }; }
    function reset(keepScore) {
      if (!keepScore) {
        score = 0; snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
        dir = nextDir = { x: 1, y: 0 }; placeFood();
      } else {
        const len = Math.max(3, Math.min(snake.length, 8));
        snake = []; for (let i = 0; i < len; i++) snake.push({ x: Math.max(0, 8 - i), y: 8 });
        dir = nextDir = { x: 1, y: 0 }; shield = 8; placeFood();
      }
      alive = true; api.setScore(score); draw();
    }
    function draw() {
      ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(148,163,184,0.06)';
      for (let i = 0; i <= N; i++) {
        ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(S, i * CELL); ctx.stroke();
      }
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2); ctx.fill();
      snake.forEach((seg, i) => {
        ctx.fillStyle = shield > 0 && shield % 2 === 0 ? '#38bdf8' : i === 0 ? '#10b981' : '#059669';
        ctx.beginPath(); ctx.roundRect(seg.x * CELL + 1.5, seg.y * CELL + 1.5, CELL - 3, CELL - 3, 5); ctx.fill();
      });
    }
    function step() {
      if (!alive) return;
      if (shield > 0) shield--;
      dir = nextDir;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      const wallHit = head.x < 0 || head.x >= N || head.y < 0 || head.y >= N;
      const selfHit = snake.some(s => s.x === head.x && s.y === head.y);
      if (wallHit || (selfHit && shield <= 0)) { alive = false; api.gameOver(score, wallHit ? 'Hit the wall!' : 'Bit yourself!'); return; }
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) { score += 10; api.setScore(score); placeFood(); }
      else snake.pop();
      draw();
    }
    const onKey = (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); setDir(0, -1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setDir(0, 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setDir(-1, 0); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setDir(1, 0); }
    };
    window.addEventListener('keydown', onKey);
    let sx = 0, sy = 0;
    canvas.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    canvas.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 18) setDir(dx > 0 ? 1 : -1, 0);
      else if (Math.abs(dy) > 18) setDir(0, dy > 0 ? 1 : -1);
    });
    const dpad = document.createElement('div'); dpad.className = 'grid grid-cols-3 gap-1.5 w-40';
    const dBtn = (txt, fn) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'py-2 rounded-lg bg-surface-800 border border-slate-700 text-white text-sm font-bold active:scale-95';
      b.textContent = txt; b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); }); return b;
    };
    dpad.append(document.createElement('div'), dBtn('▲', () => setDir(0, -1)), document.createElement('div'));
    dpad.append(dBtn('◀', () => setDir(-1, 0)), dBtn('▼', () => setDir(0, 1)), dBtn('▶', () => setDir(1, 0)));
    wrap.appendChild(dpad);
    reset(false); timer = setInterval(step, 145);
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { clearInterval(timer); window.removeEventListener('keydown', onKey); }
    };
  }

  /* =====================================================
     3. FLAPPY BALL
     ===================================================== */
  function createFlappy(container, api) {
    const W = 340, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, started = false, score = 0, y = H / 2, vy = 0, pipes = [], tickN = 0, shield = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; pipes = []; tickN = 0; started = false; }
      else { pipes = pipes.filter(p => p.x > 130 || p.x + 50 < 40); shield = 85; started = true; }
      y = H / 2; vy = 0; alive = true; api.setScore(score);
    }
    function flap() { if (!alive) return; started = true; vy = -6.8; }
    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); flap(); });
    const onKey = (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); flap(); } };
    window.addEventListener('keydown', onKey);
    const hint = document.createElement('p'); hint.className = 'text-[11px] text-slate-400'; hint.textContent = 'Tap canvas or press Space to jump';
    wrap.appendChild(hint);

    function loop() {
      raf = requestAnimationFrame(loop);
      ctx.fillStyle = '#07111f'; ctx.fillRect(0, 0, W, H);
      if (started && alive) {
        if (shield > 0) shield--;
        vy += 0.36; y += vy; tickN++;
        if (tickN % 92 === 0) {
          const gap = 122;
          pipes.push({ x: W, top: 46 + Math.random() * (H - gap - 92), gap, scored: false });
        }
        pipes.forEach(p => { p.x -= 2.4; if (!p.scored && p.x + 48 < 80) { p.scored = true; score++; api.setScore(score); } });
        pipes = pipes.filter(p => p.x > -60);
        const hitEdge = y < 10 || y > H - 10;
        const hitPipe = pipes.some(p => 80 + 12 > p.x && 80 - 12 < p.x + 48 && (y - 12 < p.top || y + 12 > p.top + p.gap));
        if ((hitEdge || hitPipe) && shield <= 0) { alive = false; api.gameOver(score, 'Crashed into obstacle!'); }
      }
      ctx.fillStyle = '#10b981';
      pipes.forEach(p => { ctx.fillRect(p.x, 0, 48, p.top); ctx.fillRect(p.x, p.top + p.gap, 48, H - p.top - p.gap); });
      ctx.fillStyle = shield > 0 && shield % 8 < 4 ? '#38bdf8' : '#fbbf24';
      ctx.beginPath(); ctx.arc(80, y, 13, 0, Math.PI * 2); ctx.fill();
      if (!started && alive) {
        ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('Tap to Start!', W / 2, H / 2 - 42);
      }
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); }
    };
  }

  /* =====================================================
     4. BRICK BREAKER
     ===================================================== */
  function createBrickBreaker(container, api) {
    const W = 360, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, level = 1;
    let pad = { x: W / 2, w: 76, h: 11 };
    let ball = { x: W / 2, y: H - 55, vx: 3.1, vy: -3.5, r: 7 };
    let bricks = [], moveDir = 0;

    function buildBricks() {
      bricks = [];
      const colors = ['#f43f5e', '#f97316', '#eab308', '#22c55e', '#38bdf8'];
      const rows = Math.min(6, 3 + level), cols = 7, bw = 44, bh = 16, gap = 5, ox = 11, oy = 38;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        bricks.push({ x: ox + c * (bw + gap), y: oy + r * (bh + gap), w: bw, h: bh, color: colors[r % colors.length] });
      }
    }
    function reset(keepScore) {
      if (!keepScore) { score = 0; level = 1; buildBricks(); }
      pad.x = W / 2;
      ball = { x: W / 2, y: H - 60, vx: (Math.random() > 0.5 ? 1 : -1) * (3 + level * 0.25), vy: -(3.4 + level * 0.25), r: 7 };
      alive = true; api.setScore(score);
    }
    const setX = (clientX) => {
      const r = canvas.getBoundingClientRect();
      pad.x = Math.max(pad.w / 2, Math.min(W - pad.w / 2, ((clientX - r.left) / r.width) * W));
    };
    canvas.addEventListener('touchmove', (e) => { if (e.touches[0]) setX(e.touches[0].clientX); }, { passive: true });
    canvas.addEventListener('pointerdown', (e) => setX(e.clientX));
    canvas.addEventListener('pointermove', (e) => { if (e.buttons) setX(e.clientX); });
    const onKey = (e) => { if (e.key === 'ArrowLeft') moveDir = -1; if (e.key === 'ArrowRight') moveDir = 1; };
    const onKeyUp = () => { moveDir = 0; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { moveDir = down ? v : 0; }));

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      if (moveDir) pad.x = Math.max(pad.w / 2, Math.min(W - pad.w / 2, pad.x + moveDir * 6.5));
      ball.x += ball.vx; ball.y += ball.vy;
      if (ball.x < ball.r || ball.x > W - ball.r) ball.vx *= -1;
      if (ball.y < ball.r) ball.vy *= -1;
      if (ball.y + ball.r >= H - 28 && ball.y - ball.r <= H - 17 && Math.abs(ball.x - pad.x) <= pad.w / 2 + ball.r) {
        ball.vy = -Math.abs(ball.vy);
        ball.vx = ((ball.x - pad.x) / (pad.w / 2)) * 4.2;
      }
      for (let i = bricks.length - 1; i >= 0; i--) {
        const b = bricks[i];
        if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w && ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) {
          bricks.splice(i, 1); ball.vy *= -1; score += 10; api.setScore(score); break;
        }
      }
      if (!bricks.length) { level++; buildBricks(); ball.y = H - 65; ball.vy = -Math.abs(ball.vy); }
      if (ball.y > H + 12) { alive = false; api.gameOver(score, 'Ball missed!'); return; }
      ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, W, H);
      bricks.forEach(b => { ctx.fillStyle = b.color; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 4); ctx.fill(); });
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.roundRect(pad.x - pad.w / 2, H - 28, pad.w, pad.h, 6); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`LVL ${level}`, 10, 18);
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); }
    };
  }

  /* =====================================================
     5. DINO JUMP (NEW — replaces Dodge Rush)
     ===================================================== */
  function createDinoJump(container, api) {
    const W = 380, H = 300, GROUND = 240;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, y = GROUND, vy = 0, jumping = false, obs = [], spawn = 0, shield = 0, t = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; obs = []; spawn = 0; t = 0; }
      else { obs = obs.filter(o => o.x > 160); shield = 85; }
      y = GROUND; vy = 0; jumping = false; alive = true;
      api.setScore(score);
    }
    function jump() {
      if (!alive || jumping) return;
      vy = -12.6;
      jumping = true;
    }
    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
    const onKey = (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); jump(); } };
    window.addEventListener('keydown', onKey);
    wrap.appendChild(makeBtnRow([['⬆ JUMP', 1, 'w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold active:scale-95 transition']], (_, down) => { if (down) jump(); }));

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      t++;
      if (shield > 0) shield--;
      const speed = 4.2 + Math.min(5.2, score * 0.01);
      if (t % 5 === 0) { score++; api.setScore(score); }

      vy += 0.68; y += vy;
      if (y >= GROUND) { y = GROUND; vy = 0; jumping = false; }

      spawn++;
      if (spawn >= Math.max(46, 86 - Math.floor(score / 25))) {
        spawn = 0;
        const flying = score > 80 && Math.random() < 0.32;
        obs.push({ x: W + 20, y: flying ? GROUND - 58 : GROUND, w: flying ? 32 : 24, h: flying ? 24 : 38, flying });
      }

      ctx.fillStyle = '#090f1d'; ctx.fillRect(0, 0, W, H);
      // ground
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, GROUND + 20); ctx.lineTo(W, GROUND + 20); ctx.stroke();

      // dino
      ctx.font = '34px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(shield > 0 && shield % 8 < 4 ? '🛡️' : '🦖', 64, y + 20);

      for (let i = obs.length - 1; i >= 0; i--) {
        const o = obs[i];
        o.x -= speed;
        if (o.x < -50) { obs.splice(i, 1); continue; }
        ctx.font = o.flying ? '26px system-ui' : '32px system-ui';
        ctx.fillText(o.flying ? '🦅' : '🌵', o.x, o.y + 20);

        if (shield <= 0 && Math.abs(o.x - 64) < 22 && Math.abs(o.y - y) < 26) {
          alive = false;
          api.gameOver(score, o.flying ? 'Hit a bird!' : 'Hit a cactus!');
          return;
        }
      }
      ctx.fillStyle = '#64748b'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'right';
      ctx.fillText(`SPD ${speed.toFixed(1)}x`, W - 12, 22);
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); }
    };
  }

  /* =====================================================
     6. SPACE BLASTER
     ===================================================== */
  function createSpaceBlaster(container, api) {
    const W = 360, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, x = W / 2, bullets = [], enemies = [], t = 0, shield = 0, moveDir = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; bullets = []; enemies = []; t = 0; }
      else { enemies = enemies.filter(e => e.y < H * 0.45); shield = 90; }
      x = W / 2; alive = true; api.setScore(score);
    }
    const setX = (clientX) => {
      const r = canvas.getBoundingClientRect();
      x = Math.max(20, Math.min(W - 20, ((clientX - r.left) / r.width) * W));
    };
    canvas.addEventListener('touchmove', (e) => { if (e.touches[0]) setX(e.touches[0].clientX); }, { passive: true });
    canvas.addEventListener('pointerdown', (e) => setX(e.clientX));
    canvas.addEventListener('pointermove', (e) => { if (e.buttons) setX(e.clientX); });
    const onKey = (e) => { if (e.key === 'ArrowLeft') moveDir = -1; if (e.key === 'ArrowRight') moveDir = 1; };
    const onKeyUp = () => { moveDir = 0; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { moveDir = down ? v : 0; }));

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      t++;
      if (shield > 0) shield--;
      if (moveDir) x = Math.max(20, Math.min(W - 20, x + moveDir * 6));
      if (t % 12 === 0) bullets.push({ x, y: H - 48 });
      if (t % Math.max(22, 48 - Math.floor(score / 40)) === 0) {
        enemies.push({ x: 24 + Math.random() * (W - 48), y: -20, vy: 1.8 + Math.min(3.2, score * 0.008) });
      }
      bullets.forEach(b => b.y -= 7.5);
      bullets = bullets.filter(b => b.y > -10);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i]; e.y += e.vy;
        let dead = false;
        for (let j = bullets.length - 1; j >= 0; j--) {
          if (Math.hypot(bullets[j].x - e.x, bullets[j].y - e.y) < 18) {
            bullets.splice(j, 1); enemies.splice(i, 1); score += 10; api.setScore(score); dead = true; break;
          }
        }
        if (dead) continue;
        if (shield <= 0 && (e.y > H - 24 || Math.hypot(e.x - x, e.y - (H - 36)) < 24)) {
          alive = false; api.gameOver(score, 'Ship breached!'); return;
        }
      }
      ctx.fillStyle = '#050814'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#38bdf8'; bullets.forEach(b => ctx.fillRect(b.x - 2, b.y, 4, 12));
      ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      enemies.forEach(e => ctx.fillText('👾', e.x, e.y));
      ctx.fillText(shield > 0 && shield % 8 < 4 ? '🛡️' : '🚀', x, H - 34);
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); }
    };
  }

  /* =====================================================
     7. MEMORY MATCH
     ===================================================== */
  function createMemoryMatch(container, api) {
    const ICONS = ['🏏', '⚽', '🏆', '🦁', '🔥', '⭐', '🎯', '🚀'];
    let deck = [], open = [], matched = 0, moves = 18, score = 0, locked = false;
    const root = document.createElement('div'); root.className = 'w-full max-w-[360px] mx-auto space-y-2.5';
    const hud = document.createElement('div'); hud.className = 'flex items-center justify-between text-xs font-bold text-slate-300 bg-surface-850 border border-slate-700 rounded-xl px-3 py-2';
    const grid = document.createElement('div'); grid.className = 'grid grid-cols-4 gap-2';
    root.append(hud, grid); container.innerHTML = ''; container.appendChild(root);

    function render() {
      grid.innerHTML = '';
      deck.forEach((card, idx) => {
        const b = document.createElement('button'); b.type = 'button';
        const show = card.done || open.includes(idx);
        b.className = `aspect-square rounded-xl border text-2xl sm:text-3xl flex items-center justify-center font-bold transition active:scale-95 ${
          card.done ? 'bg-emerald-600/20 border-emerald-500/50' : show ? 'bg-surface-800 border-sky-400' : 'bg-surface-900 border-slate-700 hover:border-rose-500/60'
        }`;
        b.textContent = show ? card.icon : '❓';
        b.addEventListener('click', () => flip(idx));
        grid.appendChild(b);
      });
      hud.innerHTML = `<span>Pairs: ${matched}/8</span><span class="${moves <= 4 ? 'text-rose-400' : 'text-amber-300'}">Moves left: ${moves}</span>`;
    }
    function flip(i) {
      if (locked || deck[i].done || open.includes(i) || moves <= 0) return;
      open.push(i); render();
      if (open.length === 2) {
        moves--; locked = true;
        const [a, b] = open;
        setTimeout(() => {
          if (deck[a].icon === deck[b].icon) {
            deck[a].done = deck[b].done = true; matched++; score += 25; api.setScore(score);
            if (matched === 8) { score += moves * 5; api.setScore(score); setTimeout(() => start(true), 500); }
          }
          open = []; locked = false; render();
          if (matched < 8 && moves <= 0) api.gameOver(score, 'Out of moves!');
        }, 520);
      }
    }
    function start(nextRound = false) {
      if (!nextRound) score = 0;
      matched = 0; moves = nextRound ? 16 : 18; open = []; locked = false;
      deck = [...ICONS, ...ICONS].map(icon => ({ icon, done: false })).sort(() => Math.random() - 0.5);
      api.setScore(score); render();
    }
    start(false);
    return {
      restart: () => start(false),
      continueGame: () => { moves += 8; open = []; locked = false; render(); },
      destroy: () => {}
    };
  }

  /* =====================================================
     8. BUBBLE POP (NEW — replaces 2048 Mini)
     ===================================================== */
  function createBubblePop(container, api) {
    const W = 360, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, lives = 3, bubbles = [], spawn = 0, shield = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; lives = 3; bubbles = []; spawn = 0; }
      else { lives = Math.max(lives, 1); bubbles = bubbles.filter(b => b.type !== 'bomb' && b.y > 70); shield = 75; }
      alive = true; api.setScore(score);
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!alive) return;
      const r = canvas.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const py = ((e.clientY - r.top) / r.height) * H;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        if (Math.hypot(b.x - px, b.y - py) <= b.r + 12) {
          if (b.type === 'bomb') {
            if (shield <= 0) { lives--; bubbles.splice(i, 1); if (lives <= 0) { alive = false; api.gameOver(score, 'Popped a bomb!'); } }
            return;
          }
          score += b.type === 'gold' ? 15 : 5;
          api.setScore(score);
          bubbles.splice(i, 1);
          return;
        }
      }
    });

    const hint = document.createElement('p'); hint.className = 'text-[11px] text-slate-400';
    hint.textContent = 'Tap bubbles before they escape • Avoid 💣';
    wrap.appendChild(hint);

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      if (shield > 0) shield--;
      spawn++;
      if (spawn >= Math.max(24, 52 - Math.floor(score / 30))) {
        spawn = 0;
        const roll = Math.random();
        const type = roll < 0.2 ? 'bomb' : roll < 0.34 ? 'gold' : 'normal';
        const r = type === 'gold' ? 20 : 24;
        const colors = ['#38bdf8', '#a855f7', '#10b981', '#f43f5e'];
        bubbles.push({
          x: r + 12 + Math.random() * (W - (r + 12) * 2),
          y: H + r,
          r,
          vy: 1.5 + Math.min(3.4, score * 0.01) + Math.random() * 0.6,
          type,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }

      ctx.fillStyle = '#061224'; ctx.fillRect(0, 0, W, H);
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.vy;
        if (b.y < -b.r) {
          bubbles.splice(i, 1);
          if (b.type !== 'bomb' && shield <= 0) {
            lives--;
            if (lives <= 0) { alive = false; api.gameOver(score, 'Too many escaped!'); return; }
          }
          continue;
        }
        if (b.type === 'bomb') {
          ctx.font = '32px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('💣', b.x, b.y);
        } else if (b.type === 'gold') {
          ctx.fillStyle = 'rgba(251,191,36,0.35)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.font = '20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('⭐', b.x, b.y);
        } else {
          ctx.fillStyle = b.color + '44'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = b.color; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.font = '14px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#e2e8f0';
      ctx.fillText('❤️'.repeat(Math.max(0, lives)), 12, 22);
      ctx.textAlign = 'right'; ctx.fillStyle = '#fbbf24'; ctx.fillText('⭐ = +15', W - 12, 22);
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => cancelAnimationFrame(raf)
    };
  }

  /* =====================================================
     9. WHACK-A-BALL
     ===================================================== */
  function createWhackABall(container, api) {
    let score = 0, lives = 3, timeLeft = 30, active = -1, activeType = 'ball', alive = true, clock = 0, spawn = 0;
    const root = document.createElement('div'); root.className = 'w-full max-w-[330px] mx-auto space-y-2.5';
    const hud = document.createElement('div'); hud.className = 'flex items-center justify-between text-xs font-bold bg-surface-850 border border-slate-700 rounded-xl px-3 py-2';
    const grid = document.createElement('div'); grid.className = 'grid grid-cols-3 gap-2.5';
    const holes = [];
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'aspect-square rounded-2xl bg-surface-900 border border-slate-700 text-4xl flex items-center justify-center active:scale-95 transition';
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!alive || i !== active) return;
        if (activeType === 'bomb') { lives--; if (lives <= 0) { endGame('Hit a bomb!'); return; } }
        else { score += activeType === 'star' ? 15 : 5; api.setScore(score); }
        active = -1; render();
      });
      holes.push(b); grid.appendChild(b);
    }
    root.append(hud, grid); container.innerHTML = ''; container.appendChild(root);
    function endGame(msg) { alive = false; active = -1; render(); api.gameOver(score, msg); }
    function render() {
      hud.innerHTML = `<span>${'❤️'.repeat(Math.max(0, lives))}</span><span class="text-sky-300">⏱ ${timeLeft}s</span>`;
      holes.forEach((b, i) => {
        if (i === active) {
          b.textContent = activeType === 'bomb' ? '💣' : activeType === 'star' ? '🏆' : '🏏';
          b.className = 'aspect-square rounded-2xl border-2 text-4xl flex items-center justify-center active:scale-95 transition ' +
            (activeType === 'bomb' ? 'bg-rose-950/60 border-rose-500' : 'bg-emerald-950/50 border-emerald-400');
        } else {
          b.textContent = '';
          b.className = 'aspect-square rounded-2xl bg-surface-900 border border-slate-700 text-4xl flex items-center justify-center';
        }
      });
    }
    function startTimers() {
      clearInterval(clock); clearInterval(spawn);
      clock = setInterval(() => { if (!alive) return; timeLeft--; render(); if (timeLeft <= 0) endGame('Time up!'); }, 1000);
      spawn = setInterval(() => {
        if (!alive) return;
        active = Math.floor(Math.random() * 9);
        const r = Math.random(); activeType = r < 0.22 ? 'bomb' : r < 0.36 ? 'star' : 'ball';
        render();
      }, 680);
    }
    function reset(keepScore) {
      if (!keepScore) { score = 0; lives = 3; timeLeft = 30; }
      else { lives = Math.max(lives, 1); timeLeft = Math.max(timeLeft, 15); }
      alive = true; active = -1; api.setScore(score); render(); startTimers();
    }
    reset(false);
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { clearInterval(clock); clearInterval(spawn); }
    };
  }

  /* =====================================================
     10. PONG PRO (NEW — replaces Color Tap)
     ===================================================== */
  function createPongPro(container, api) {
    const W = 360, H = 400;
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, moveDir = 0, waitFrames = 0;
    let player = { x: W / 2, w: 78, h: 12 };
    let ai = { x: W / 2, w: 68, h: 12 };
    let ball = { x: W / 2, y: H / 2, vx: 3.1, vy: 3.6, r: 8 };

    function serve() {
      ball = { x: W / 2, y: H / 2, vx: (Math.random() > 0.5 ? 1 : -1) * (2.9 + Math.min(2.2, score * 0.015)), vy: 3.5 + Math.min(2.4, score * 0.015), r: 8 };
      waitFrames = 32;
    }
    function reset(keepScore) {
      if (!keepScore) score = 0;
      player.x = ai.x = W / 2;
      serve();
      alive = true;
      api.setScore(score);
    }
    const setX = (clientX) => {
      const r = canvas.getBoundingClientRect();
      player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, ((clientX - r.left) / r.width) * W));
    };
    canvas.addEventListener('touchmove', (e) => { if (e.touches[0]) setX(e.touches[0].clientX); }, { passive: true });
    canvas.addEventListener('pointerdown', (e) => setX(e.clientX));
    canvas.addEventListener('pointermove', (e) => { if (e.buttons) setX(e.clientX); });
    const onKey = (e) => { if (e.key === 'ArrowLeft') moveDir = -1; if (e.key === 'ArrowRight') moveDir = 1; };
    const onKeyUp = () => { moveDir = 0; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { moveDir = down ? v : 0; }));

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      if (moveDir) player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x + moveDir * 6.5));
      if (waitFrames > 0) waitFrames--;
      else {
        ball.x += ball.vx; ball.y += ball.vy;
        if (ball.x < ball.r || ball.x > W - ball.r) ball.vx *= -1;
        // AI paddle
        const aiSpeed = 2.6 + Math.min(2.6, score * 0.012);
        if (ai.x < ball.x - 6) ai.x += aiSpeed;
        else if (ai.x > ball.x + 6) ai.x -= aiSpeed;
        ai.x = Math.max(ai.w / 2, Math.min(W - ai.w / 2, ai.x));
        // AI bounce
        if (ball.y - ball.r <= 34 && ball.y + ball.r >= 22 && Math.abs(ball.x - ai.x) <= ai.w / 2 + ball.r && ball.vy < 0) {
          ball.vy = Math.abs(ball.vy) * 1.03;
          ball.vx = ((ball.x - ai.x) / (ai.w / 2)) * 4.0;
        }
        // Player bounce
        if (ball.y + ball.r >= H - 34 && ball.y - ball.r <= H - 22 && Math.abs(ball.x - player.x) <= player.w / 2 + ball.r && ball.vy > 0) {
          ball.vy = -Math.abs(ball.vy) * 1.03;
          ball.vx = ((ball.x - player.x) / (player.w / 2)) * 4.4;
          score += 10; api.setScore(score);
        }
        if (ball.y < -12) { score += 30; api.setScore(score); serve(); }
        if (ball.y > H + 12) { alive = false; api.gameOver(score, 'Ball passed you!'); return; }
      }
      ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(148,163,184,0.22)'; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.roundRect(ai.x - ai.w / 2, 22, ai.w, ai.h, 6); ctx.fill();
      ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.roundRect(player.x - player.w / 2, H - 34, player.w, player.h, 6); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('AI BOT', W / 2, 14);
    }
    reset(false); loop();
    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); }
    };
  }

  /* =====================================================
     GAMES CATALOG & CONTROLLER
     ===================================================== */
  const GAMES = [
    { id: 'cricket-catch', icon: '🏏', name: 'Cricket Catch', desc: 'Catch balls & sixes, dodge bombs!', tag: 'HOT', create: createCricketCatch },
    { id: 'snake', icon: '🐍', name: 'Snake Classic', desc: 'Eat apples & grow long.', tag: 'Classic', create: createSnake },
    { id: 'flappy', icon: '🐦', name: 'Flappy Ball', desc: 'Tap to fly through gaps.', tag: 'Arcade', create: createFlappy },
    { id: 'brick-breaker', icon: '🧱', name: 'Brick Breaker', desc: 'Smash every brick row!', tag: 'Action', create: createBrickBreaker },
    { id: 'dino-jump', icon: '🦖', name: 'Dino Jump', desc: 'Jump cacti & flying birds!', tag: 'NEW', create: createDinoJump },
    { id: 'space-blaster', icon: '🚀', name: 'Space Blaster', desc: 'Auto-fire & defend your ship.', tag: 'Shooter', create: createSpaceBlaster },
    { id: 'memory-match', icon: '🃏', name: 'Memory Match', desc: 'Match 8 pairs before moves end.', tag: 'Puzzle', create: createMemoryMatch },
    { id: 'bubble-pop', icon: '🫧', name: 'Bubble Pop', desc: 'Pop bubbles & golden stars!', tag: 'NEW', create: createBubblePop },
    { id: 'whack-a-ball', icon: '🎯', name: 'Whack-a-Ball', desc: 'Fast tap reflex challenge.', tag: 'Reflex', create: createWhackABall },
    { id: 'pong-pro', icon: '🏓', name: 'Pong Pro', desc: 'Beat the AI paddle rally!', tag: 'NEW', create: createPongPro }
  ];

  let activeGame = null, activeInstance = null, continuesUsed = 0, lastScore = 0, adTimer = 0, isPseudoFull = false;

  function updatePlayerBadge() {
    const el = document.getElementById('activePlayerNameBadge');
    const name = getPlayerName();
    if (el) el.textContent = name ? `👤 ${name}` : '👤 Set Name';
  }

  function renderCatalog() {
    const grid = document.getElementById('gamesCatalogGrid');
    if (!grid) return;
    grid.innerHTML = GAMES.map(g => {
      const best = getBest(g.id);
      return `
        <button type="button" data-game-id="${g.id}" class="game-card text-left bg-surface-850 hover:bg-surface-800 border border-slate-700/80 hover:border-amber-400/60 rounded-2xl p-3 flex flex-col gap-2 active:scale-95 transition">
          <div class="flex items-start justify-between gap-2">
            <div class="w-12 h-12 rounded-xl bg-surface-900 border border-slate-700/80 flex items-center justify-center text-2xl shrink-0">${g.icon}</div>
            <span class="text-[9px] font-bold px-2 py-0.5 rounded-full ${g.tag === 'NEW' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'}">${g.tag}</span>
          </div>
          <div class="min-w-0">
            <h3 class="text-xs sm:text-sm font-bold text-white truncate">${g.name}</h3>
            <p class="text-[10px] text-slate-400 line-clamp-2 mt-0.5">${g.desc}</p>
          </div>
          <div class="flex items-center justify-between text-[10px] font-semibold mt-auto pt-1 border-t border-slate-800">
            <span class="text-emerald-400">Best: ${best}</span>
            <span class="text-rose-400">Play →</span>
          </div>
        </button>
      `;
    }).join('');
    grid.querySelectorAll('.game-card').forEach(b => b.addEventListener('click', () => launchGame(b.dataset.gameId)));
  }

  function populateLeaderboardFilter() {
    const sel = document.getElementById('leaderboardGameFilter');
    if (!sel || sel.options.length > 1) return;
    GAMES.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `${g.icon} ${g.name}`;
      sel.appendChild(opt);
    });
  }

  async function renderLeaderboard() {
    populateLeaderboardFilter();
    const listEl = document.getElementById('leaderboardList');
    const modeEl = document.getElementById('leaderboardModeBadge');
    const filter = document.getElementById('leaderboardGameFilter')?.value || 'overall';
    if (!listEl) return;
    listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Loading scores...</p>';

    const { data, isGlobal } = await fetchBoard();
    if (modeEl) {
      modeEl.textContent = isGlobal ? '🌐 Global Live' : '📱 Local Device (Add Firebase for Global)';
      modeEl.className = isGlobal
        ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
        : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30';
    }

    const meKey = normalizeKey(getPlayerName());
    const rows = Object.entries(data || {}).map(([key, p]) => {
      const scores = (p && p.scores) || {};
      const val = filter === 'overall'
        ? Object.values(scores).reduce((a, b) => a + (Number(b) || 0), 0)
        : (Number(scores[filter]) || 0);
      return { key, name: (p && p.name) || key, score: val };
    }).filter(r => r.score > 0 || r.key === meKey).sort((a, b) => b.score - a.score).slice(0, 20);

    if (!rows.length) {
      listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">No scores yet! Play a game to claim #1 🏆</p>';
      return;
    }

    listEl.innerHTML = rows.map((r, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      const isMe = r.key === meKey;
      return `
        <div class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${isMe ? 'bg-amber-500/10 border-amber-400/50' : 'bg-surface-850 border-slate-800'}">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-7 text-center text-sm font-black text-slate-300 shrink-0">${medal}</span>
            <span class="text-xs sm:text-sm font-bold text-white truncate">${r.name.replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]))}</span>
            ${isMe ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-400 text-black shrink-0">YOU</span>' : ''}
          </div>
          <span class="text-xs sm:text-sm font-extrabold text-emerald-400 shrink-0">${r.score} pts</span>
        </div>
      `;
    }).join('');
  }

  function openNameModal(allowCancel = false) {
    const modal = document.getElementById('playerNameModal');
    const input = document.getElementById('playerNameInput');
    const err = document.getElementById('playerNameError');
    const cancel = document.getElementById('playerNameCancelBtn');
    if (!modal || !input) return;
    input.value = getPlayerName();
    if (err) err.classList.add('hidden');
    if (cancel) cancel.classList.toggle('hidden', !allowCancel);
    modal.classList.remove('hidden');
    setTimeout(() => input.focus(), 60);
  }

  async function submitPlayerName() {
    const input = document.getElementById('playerNameInput');
    const err = document.getElementById('playerNameError');
    const btn = document.getElementById('playerNameSaveBtn');
    if (!input || !btn) return;
    btn.disabled = true;
    btn.textContent = 'Checking...';
    const res = await registerPlayerNameRemoteOrLocal(input.value);
    btn.disabled = false;
    btn.textContent = 'Save & Play 🎮';
    if (!res.ok) {
      if (err) { err.textContent = res.error; err.classList.remove('hidden'); }
      return;
    }
    document.getElementById('playerNameModal')?.classList.add('hidden');
    updatePlayerBadge();
    renderCatalog();
    if (!document.getElementById('gamesLeaderboardView')?.classList.contains('hidden')) renderLeaderboard();
  }

  function launchGame(id) {
    if (!getPlayerName()) { openNameModal(false); return; }
    const meta = GAMES.find(g => g.id === id);
    if (!meta) return;
    stopActiveGame();
    activeGame = meta; continuesUsed = 0; lastScore = 0;

    document.getElementById('gamesCatalogView')?.classList.add('hidden');
    document.getElementById('gamesLeaderboardView')?.classList.add('hidden');
    document.getElementById('gameStageView')?.classList.remove('hidden');
    document.getElementById('gameOverOverlay')?.classList.add('hidden');
    document.getElementById('activeGameTitle').textContent = `${meta.icon} ${meta.name}`;
    document.getElementById('activeGameBest').textContent = `Best: ${getBest(meta.id)}`;
    document.getElementById('activeGameScore').textContent = '0';

    const stage = document.getElementById('gameCanvasHost');
    activeInstance = meta.create(stage, {
      setScore: (s) => {
        lastScore = s;
        document.getElementById('activeGameScore').textContent = String(s);
        document.getElementById('activeGameBest').textContent = `Best: ${saveBest(meta.id, s)}`;
      },
      gameOver: (s, msg) => {
        lastScore = s;
        const best = saveBest(meta.id, s);
        document.getElementById('activeGameBest').textContent = `Best: ${best}`;
        document.getElementById('gameOverScore').textContent = String(s);
        document.getElementById('gameOverBest').textContent = String(best);
        document.getElementById('gameOverReason').textContent = msg || 'Game Over!';
        const canCont = continuesUsed < MAX_CONTINUES;
        const contBtn = document.getElementById('watchAdContinueBtn');
        if (contBtn) {
          contBtn.classList.toggle('hidden', !canCont);
          contBtn.textContent = `▶ Watch Ad & Continue (${MAX_CONTINUES - continuesUsed} left)`;
        }
        document.getElementById('gameOverOverlay')?.classList.remove('hidden');
      }
    });
  }

  function exitGameFullscreen() {
    const stage = document.getElementById('gameStageView');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (stage && isPseudoFull) {
      stage.classList.remove('game-pseudo-full');
      document.body.classList.remove('overflow-hidden');
      isPseudoFull = false;
    }
    const fBtn = document.getElementById('gameFullscreenBtn');
    if (fBtn) fBtn.textContent = '⛶ Full';
  }

  function toggleGameFullscreen() {
    const stage = document.getElementById('gameStageView');
    const fBtn = document.getElementById('gameFullscreenBtn');
    if (!stage) return;
    if (document.fullscreenElement || isPseudoFull) {
      exitGameFullscreen();
      return;
    }
    if (stage.requestFullscreen) {
      stage.requestFullscreen().then(() => {
        if (fBtn) fBtn.textContent = '✕ Exit';
      }).catch(() => {
        stage.classList.add('game-pseudo-full');
        document.body.classList.add('overflow-hidden');
        isPseudoFull = true;
        if (fBtn) fBtn.textContent = '✕ Exit';
      });
    } else {
      stage.classList.add('game-pseudo-full');
      document.body.classList.add('overflow-hidden');
      isPseudoFull = true;
      if (fBtn) fBtn.textContent = '✕ Exit';
    }
  }

  document.addEventListener('fullscreenchange', () => {
    const fBtn = document.getElementById('gameFullscreenBtn');
    if (fBtn && !document.fullscreenElement && !isPseudoFull) fBtn.textContent = '⛶ Full';
  });

  function stopActiveGame() {
    exitGameFullscreen();
    if (activeInstance?.destroy) { try { activeInstance.destroy(); } catch {} }
    activeInstance = null; activeGame = null;
  }

  function backToCatalog() {
    stopActiveGame();
    document.getElementById('gameStageView')?.classList.add('hidden');
    document.getElementById('gamesLeaderboardView')?.classList.add('hidden');
    document.getElementById('gamesCatalogView')?.classList.remove('hidden');
    renderCatalog();
  }

  function openLeaderboard() {
    stopActiveGame();
    document.getElementById('gameStageView')?.classList.add('hidden');
    document.getElementById('gamesCatalogView')?.classList.add('hidden');
    document.getElementById('gamesLeaderboardView')?.classList.remove('hidden');
    renderLeaderboard();
  }

  function restartActiveGame() {
    if (!activeInstance) return;
    continuesUsed = 0;
    document.getElementById('gameOverOverlay')?.classList.add('hidden');
    activeInstance.restart();
  }

  function openRewardedAdModal() {
    if (!activeInstance || continuesUsed >= MAX_CONTINUES) return;
    const modal = document.getElementById('rewardedAdModal');
    const host = document.getElementById('rewardedAdFrameHost');
    const btn = document.getElementById('claimContinueBtn');
    const bar = document.getElementById('rewardedAdProgress');
    const label = document.getElementById('rewardedAdCountdown');
    const sponsor = document.getElementById('rewardedAdSponsorLink');
    if (!modal || !host || !btn) return;

    const cfg = (typeof ADSTERRA_CONFIG !== 'undefined' && ADSTERRA_CONFIG.rewardedAd) || {};
    const direct = cfg.directLink || '';
    if (sponsor) {
      sponsor.href = direct || '#';
      sponsor.classList.toggle('hidden', !/^https?:\/\//i.test(direct));
    }

    host.innerHTML = '';
    if (/^https?:\/\//i.test(cfg.scriptSrc || '')) {
      const iframe = document.createElement('iframe');
      iframe.title = 'Rewarded Ad Break';
      iframe.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
      iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      iframe.style.cssText = 'width:100%;height:180px;border:0;display:block;background:#07090e;';
      const safeSrc = cfg.scriptSrc.replace(/"/g, '&quot;');
      const safeId = (cfg.containerId || 'rewarded-ad-slot').replace(/[^a-zA-Z0-9_-]/g, '');
      iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:6px;background:#07090e;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100%;overflow:hidden;box-sizing:border-box}#${safeId}{width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}</style></head><body><div id="${safeId}"></div><script async data-cfasync="false" src="${safeSrc}"><\/script></body></html>`;
      host.appendChild(iframe);
    } else {
      host.innerHTML = '<div class="h-[180px] flex items-center justify-center text-xs text-slate-400">Sponsored Break</div>';
    }

    let left = Math.max(3, Number(cfg.countdownSec) || 5);
    const total = left;
    btn.disabled = true;
    btn.className = 'w-full py-3 rounded-xl text-sm font-bold bg-slate-700 text-slate-400 cursor-not-allowed transition';
    btn.textContent = `Wait ${left}s to Continue...`;
    label.textContent = `Ad break: ${left}s`;
    bar.style.width = '0%';
    modal.classList.remove('hidden');

    clearInterval(adTimer);
    adTimer = setInterval(() => {
      left--;
      bar.style.width = Math.min(100, ((total - left) / total) * 100) + '%';
      if (left <= 0) {
        clearInterval(adTimer);
        label.textContent = '✓ Ready to continue!';
        btn.disabled = false;
        btn.className = 'w-full py-3 rounded-xl text-sm font-extrabold bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-lg shadow-emerald-600/30 transition';
        btn.textContent = `✓ Continue from Score ${lastScore}`;
      } else {
        label.textContent = `Ad break: ${left}s`;
        btn.textContent = `Wait ${left}s to Continue...`;
      }
    }, 1000);
  }

  function closeRewardedAdModal() {
    clearInterval(adTimer);
    document.getElementById('rewardedAdModal')?.classList.add('hidden');
    const host = document.getElementById('rewardedAdFrameHost');
    if (host) host.innerHTML = '';
  }

  function claimContinue() {
    if (!activeInstance) { closeRewardedAdModal(); return; }
    continuesUsed++;
    closeRewardedAdModal();
    document.getElementById('gameOverOverlay')?.classList.add('hidden');
    activeInstance.continueGame();
  }

  window.CeylonGames = {
    open: function () {
      document.getElementById('gamesSection')?.classList.remove('hidden');
      document.getElementById('tvViewWrapper')?.classList.add('hidden');
      document.getElementById('gamesNavBtn')?.classList.add('bg-amber-500', 'text-black', 'border-amber-400');
      document.getElementById('gamesNavBtn')?.classList.remove('bg-surface-850', 'text-amber-300', 'border-amber-500/40');
      document.getElementById('nav-Games')?.classList.add('text-amber-400');
      document.getElementById('nav-Games')?.classList.remove('text-slate-400');
      updatePlayerBadge();
      renderCatalog();
      if (!getPlayerName()) openNameModal(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    close: function () {
      stopActiveGame();
      document.getElementById('gamesSection')?.classList.add('hidden');
      document.getElementById('tvViewWrapper')?.classList.remove('hidden');
      document.getElementById('gamesNavBtn')?.classList.remove('bg-amber-500', 'text-black', 'border-amber-400');
      document.getElementById('gamesNavBtn')?.classList.add('bg-surface-850', 'text-amber-300', 'border-amber-500/40');
      document.getElementById('nav-Games')?.classList.remove('text-amber-400');
      document.getElementById('nav-Games')?.classList.add('text-slate-400');
      document.getElementById('gameStageView')?.classList.add('hidden');
      document.getElementById('gamesLeaderboardView')?.classList.add('hidden');
      document.getElementById('gamesCatalogView')?.classList.remove('hidden');
    },
    backToCatalog,
    openLeaderboard,
    renderLeaderboard,
    openNameModal,
    submitPlayerName,
    toggleGameFullscreen,
    restartActiveGame,
    openRewardedAdModal,
    closeRewardedAdModal,
    claimContinue
  };
})();
