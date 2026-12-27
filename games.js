/* CeylonCast Mini Games Arcade — 10 lightweight HTML5 games with Rewarded Ad Continue */
(function () {
  'use strict';

  const BEST_PREFIX = 'ceyloncast_best_';
  const MAX_CONTINUES = 2;

  function getBest(id) {
    try { return Number(localStorage.getItem(BEST_PREFIX + id) || 0) || 0; } catch { return 0; }
  }
  function saveBest(id, score) {
    const prev = getBest(id);
    if (score > prev) {
      try { localStorage.setItem(BEST_PREFIX + id, String(score)); } catch {}
      return score;
    }
    return prev;
  }

  /* ---------- Small Helper: Canvas creator ---------- */
  function makeCanvas(container, w = 360, h = 420) {
    const wrap = document.createElement('div');
    wrap.className = 'w-full flex flex-col items-center gap-2 select-none';
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = 'w-full max-w-[380px] rounded-xl border border-slate-700/80 bg-[#070b14] touch-none shadow-inner';
    wrap.appendChild(canvas);
    container.innerHTML = '';
    container.appendChild(wrap);
    return { wrap, canvas, ctx: canvas.getContext('2d') };
  }

  function makeBtnRow(labels, onPress) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-center gap-2 w-full max-w-[380px]';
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
      player.x = W / 2;
      alive = true;
      api.setScore(score);
    }

    function setPointer(clientX) {
      const r = canvas.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * W;
      player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, x));
    }
    const onTouch = (e) => { if (e.touches[0]) setPointer(e.touches[0].clientX); };
    const onMove = (e) => { if (e.buttons) setPointer(e.clientX); };
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') moveDir = -1;
      if (e.key === 'ArrowRight') moveDir = 1;
    };
    const onKeyUp = () => { moveDir = 0; };
    canvas.addEventListener('touchmove', onTouch, { passive: true });
    canvas.addEventListener('pointerdown', (e) => setPointer(e.clientX));
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);

    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { moveDir = down ? v : 0; }));

    function tick() {
      raf = requestAnimationFrame(tick);
      if (!alive) return;
      if (moveDir) player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x + moveDir * 6.2));
      if (shield > 0) shield--;
      spawnTimer++;
      const rate = Math.max(20, 46 - Math.floor(score / 8));
      if (spawnTimer >= rate) {
        spawnTimer = 0;
        const roll = Math.random();
        const type = roll < 0.24 ? 'bomb' : roll < 0.36 ? 'six' : 'ball';
        items.push({ x: 22 + Math.random() * (W - 44), y: -16, vy: 2.7 + Math.min(4.2, score * 0.04) + Math.random(), type });
      }

      ctx.fillStyle = '#07131a';
      ctx.fillRect(0, 0, W, H);
      // subtle pitch stripe
      ctx.fillStyle = 'rgba(16,185,129,0.08)';
      ctx.fillRect(W * 0.3, 0, W * 0.4, H);

      // update items
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy;
        const hit = it.y + 12 >= H - 36 && it.y - 12 <= H - 20 && Math.abs(it.x - player.x) <= player.w / 2 + 12;
        if (hit) {
          if (it.type === 'bomb') {
            if (shield <= 0) {
              lives--;
              if (lives <= 0) { alive = false; items.splice(i, 1); api.gameOver(score, 'Caught a bomb!'); return; }
            }
          } else {
            score += it.type === 'six' ? 6 : 1;
            api.setScore(score);
          }
          items.splice(i, 1);
          continue;
        }
        if (it.y > H + 20) {
          if (it.type !== 'bomb' && shield <= 0) {
            lives--;
            if (lives <= 0) { alive = false; api.gameOver(score, 'Dropped the ball!'); return; }
          }
          items.splice(i, 1);
          continue;
        }
        ctx.font = '22px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.type === 'bomb' ? '💣' : it.type === 'six' ? '⭐' : '🏏', it.x, it.y);
      }

      // player bat/glove
      ctx.fillStyle = shield > 0 && shield % 8 < 4 ? '#38bdf8' : '#f43f5e';
      ctx.beginPath();
      ctx.roundRect(player.x - player.w / 2, H - 36, player.w, player.h, 7);
      ctx.fill();

      // lives HUD
      ctx.font = '14px system-ui';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('❤️'.repeat(Math.max(0, lives)), 12, 22);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('⭐ = +6', W - 12, 22);
    }
    reset(false);
    tick();

    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('keyup', onKeyUp);
      }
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

    function setDir(x, y) {
      if (x !== -dir.x || y !== -dir.y) nextDir = { x, y };
    }

    function reset(keepScore) {
      if (!keepScore) {
        score = 0;
        snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
        dir = nextDir = { x: 1, y: 0 };
        placeFood();
      } else {
        const len = Math.max(3, Math.min(snake.length, 8));
        snake = [];
        for (let i = 0; i < len; i++) snake.push({ x: Math.max(0, 8 - i), y: 8 });
        dir = nextDir = { x: 1, y: 0 };
        shield = 8;
        placeFood();
      }
      alive = true;
      api.setScore(score);
      draw();
    }

    function draw() {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(148,163,184,0.06)';
      for (let i = 0; i <= N; i++) {
        ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(S, i * CELL); ctx.stroke();
      }
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
      ctx.fill();

      snake.forEach((seg, i) => {
        ctx.fillStyle = shield > 0 && shield % 2 === 0 ? '#38bdf8' : i === 0 ? '#10b981' : '#059669';
        ctx.beginPath();
        ctx.roundRect(seg.x * CELL + 1.5, seg.y * CELL + 1.5, CELL - 3, CELL - 3, 5);
        ctx.fill();
      });
    }

    function step() {
      if (!alive) return;
      if (shield > 0) shield--;
      dir = nextDir;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      const wallHit = head.x < 0 || head.x >= N || head.y < 0 || head.y >= N;
      const selfHit = snake.some(s => s.x === head.x && s.y === head.y);
      if (wallHit || (selfHit && shield <= 0)) {
        alive = false;
        api.gameOver(score, wallHit ? 'Hit the wall!' : 'Bit yourself!');
        return;
      }
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) {
        score += 10;
        api.setScore(score);
        placeFood();
      } else {
        snake.pop();
      }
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

    const dpad = document.createElement('div');
    dpad.className = 'grid grid-cols-3 gap-1.5 w-40';
    const dBtn = (txt, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'py-2 rounded-lg bg-surface-800 border border-slate-700 text-white text-sm font-bold active:scale-95';
      b.textContent = txt;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
      return b;
    };
    dpad.append(document.createElement('div'), dBtn('▲', () => setDir(0, -1)), document.createElement('div'));
    dpad.append(dBtn('◀', () => setDir(-1, 0)), dBtn('▼', () => setDir(0, 1)), dBtn('▶', () => setDir(1, 0)));
    wrap.appendChild(dpad);

    reset(false);
    timer = setInterval(step, 145);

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
      y = H / 2; vy = 0; alive = true;
      api.setScore(score);
    }

    function flap() {
      if (!alive) return;
      started = true;
      vy = -6.8;
    }

    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); flap(); });
    const onKey = (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); flap(); } };
    window.addEventListener('keydown', onKey);

    const hint = document.createElement('p');
    hint.className = 'text-[11px] text-slate-400';
    hint.textContent = 'Tap canvas or press Space to jump';
    wrap.appendChild(hint);

    function loop() {
      raf = requestAnimationFrame(loop);
      ctx.fillStyle = '#07111f';
      ctx.fillRect(0, 0, W, H);

      if (started && alive) {
        if (shield > 0) shield--;
        vy += 0.36;
        y += vy;
        tickN++;
        if (tickN % 92 === 0) {
          const gap = 122;
          const top = 46 + Math.random() * (H - gap - 92);
          pipes.push({ x: W, top, gap, scored: false });
        }
        pipes.forEach(p => {
          p.x -= 2.4;
          if (!p.scored && p.x + 48 < 80) { p.scored = true; score++; api.setScore(score); }
        });
        pipes = pipes.filter(p => p.x > -60);

        const hitEdge = y < 10 || y > H - 10;
        const hitPipe = pipes.some(p => 80 + 12 > p.x && 80 - 12 < p.x + 48 && (y - 12 < p.top || y + 12 > p.top + p.gap));
        if ((hitEdge || hitPipe) && shield <= 0) {
          alive = false;
          api.gameOver(score, 'Crashed into obstacle!');
        }
      }

      // pipes
      ctx.fillStyle = '#10b981';
      pipes.forEach(p => {
        ctx.fillRect(p.x, 0, 48, p.top);
        ctx.fillRect(p.x, p.top + p.gap, 48, H - p.top - p.gap);
      });

      // ball
      ctx.fillStyle = shield > 0 && shield % 8 < 4 ? '#38bdf8' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(80, y, 13, 0, Math.PI * 2);
      ctx.fill();

      if (!started && alive) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 16px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('Tap to Start!', W / 2, H / 2 - 42);
      }
    }
    reset(false);
    loop();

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
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          bricks.push({ x: ox + c * (bw + gap), y: oy + r * (bh + gap), w: bw, h: bh, color: colors[r % colors.length] });
        }
      }
    }

    function reset(keepScore) {
      if (!keepScore) { score = 0; level = 1; buildBricks(); }
      pad.x = W / 2;
      ball = { x: W / 2, y: H - 60, vx: (Math.random() > 0.5 ? 1 : -1) * (3 + level * 0.25), vy: -(3.4 + level * 0.25), r: 7 };
      alive = true;
      api.setScore(score);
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
          bricks.splice(i, 1);
          ball.vy *= -1;
          score += 10;
          api.setScore(score);
          break;
        }
      }
      if (!bricks.length) { level++; buildBricks(); ball.y = H - 65; ball.vy = -Math.abs(ball.vy); }
      if (ball.y > H + 12) { alive = false; api.gameOver(score, 'Ball missed!'); return; }

      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);
      bricks.forEach(b => { ctx.fillStyle = b.color; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 4); ctx.fill(); });
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.roundRect(pad.x - pad.w / 2, H - 28, pad.w, pad.h, 6); ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`LVL ${level}`, 10, 18);
    }
    reset(false);
    loop();

    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); }
    };
  }

  /* =====================================================
     5. DODGE RUSH (3-LANE HIGHWAY)
     ===================================================== */
  function createDodgeRush(container, api) {
    const W = 330, H = 400, LANES = [65, 165, 265];
    const { wrap, canvas, ctx } = makeCanvas(container, W, H);
    let raf = 0, alive = true, score = 0, lane = 1, cars = [], spawn = 0, shield = 0, stripeY = 0;

    function reset(keepScore) {
      if (!keepScore) { score = 0; cars = []; spawn = 0; lane = 1; }
      else { cars = cars.filter(c => c.y < H * 0.45); shield = 80; }
      alive = true;
      api.setScore(score);
    }

    function move(d) { lane = Math.max(0, Math.min(2, lane + d)); }
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      lane = x < W / 3 ? 0 : x < (2 * W) / 3 ? 1 : 2;
    });
    const onKey = (e) => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); };
    window.addEventListener('keydown', onKey);
    wrap.appendChild(makeBtnRow([['◀ Left', -1], ['Right ▶', 1]], (v, down) => { if (down) move(v); }));

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!alive) return;
      if (shield > 0) shield--;
      const speed = 3.6 + Math.min(5.2, score * 0.015);
      stripeY = (stripeY + speed * 1.4) % 40;
      spawn++;
      if (spawn >= Math.max(24, 52 - Math.floor(score / 25))) {
        spawn = 0;
        cars.push({ lane: Math.floor(Math.random() * 3), y: -50, color: ['#f43f5e', '#f97316', '#eab308'][Math.floor(Math.random() * 3)] });
      }
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(226,232,240,0.22)';
      ctx.setLineDash([18, 22]);
      ctx.lineWidth = 3;
      [115, 215].forEach(lx => {
        ctx.beginPath(); ctx.moveTo(lx, -40 + stripeY); ctx.lineTo(lx, H + 40); ctx.stroke();
      });
      ctx.setLineDash([]);

      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        c.y += speed;
        if (c.y > H + 50) { cars.splice(i, 1); score += 5; api.setScore(score); continue; }
        ctx.fillStyle = c.color;
        ctx.beginPath(); ctx.roundRect(LANES[c.lane] - 21, c.y, 42, 62, 8); ctx.fill();
        if (shield <= 0 && c.lane === lane && c.y + 56 > H - 92 && c.y < H - 30) {
          alive = false;
          api.gameOver(score, 'Crash!');
          return;
        }
      }
      ctx.fillStyle = shield > 0 && shield % 8 < 4 ? '#38bdf8' : '#10b981';
      ctx.beginPath(); ctx.roundRect(LANES[lane] - 21, H - 92, 42, 62, 8); ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(LANES[lane] - 14, H - 80, 28, 12);
    }
    reset(false);
    loop();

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
      x = W / 2; alive = true;
      api.setScore(score);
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
        const e = enemies[i];
        e.y += e.vy;
        let dead = false;
        for (let j = bullets.length - 1; j >= 0; j--) {
          if (Math.hypot(bullets[j].x - e.x, bullets[j].y - e.y) < 18) {
            bullets.splice(j, 1); enemies.splice(i, 1); score += 10; api.setScore(score); dead = true; break;
          }
        }
        if (dead) continue;
        if (shield <= 0 && (e.y > H - 24 || Math.hypot(e.x - x, e.y - (H - 36)) < 24)) {
          alive = false;
          api.gameOver(score, 'Ship breached!');
          return;
        }
      }

      ctx.fillStyle = '#050814';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#38bdf8';
      bullets.forEach(b => ctx.fillRect(b.x - 2, b.y, 4, 12));
      ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      enemies.forEach(e => ctx.fillText('👾', e.x, e.y));
      ctx.fillText(shield > 0 && shield % 8 < 4 ? '🛡️' : '🚀', x, H - 34);
    }
    reset(false);
    loop();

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

    const root = document.createElement('div');
    root.className = 'w-full max-w-[360px] mx-auto space-y-2.5';
    const hud = document.createElement('div');
    hud.className = 'flex items-center justify-between text-xs font-bold text-slate-300 bg-surface-850 border border-slate-700 rounded-xl px-3 py-2';
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-4 gap-2';
    root.append(hud, grid);
    container.innerHTML = '';
    container.appendChild(root);

    function updateHud() {
      hud.innerHTML = `<span>Pairs: ${matched}/8</span><span class="${moves <= 4 ? 'text-rose-400' : 'text-amber-300'}">Moves left: ${moves}</span>`;
    }

    function render() {
      grid.innerHTML = '';
      deck.forEach((card, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        const show = card.done || open.includes(idx);
        b.className = `aspect-square rounded-xl border text-2xl sm:text-3xl flex items-center justify-center font-bold transition active:scale-95 ${
          card.done ? 'bg-emerald-600/20 border-emerald-500/50' : show ? 'bg-surface-800 border-sky-400' : 'bg-surface-900 border-slate-700 hover:border-rose-500/60'
        }`;
        b.textContent = show ? card.icon : '❓';
        b.addEventListener('click', () => flip(idx));
        grid.appendChild(b);
      });
      updateHud();
    }

    function flip(i) {
      if (locked || deck[i].done || open.includes(i) || moves <= 0) return;
      open.push(i);
      render();
      if (open.length === 2) {
        moves--;
        locked = true;
        const [a, b] = open;
        setTimeout(() => {
          if (deck[a].icon === deck[b].icon) {
            deck[a].done = deck[b].done = true;
            matched++;
            score += 25;
            api.setScore(score);
            if (matched === 8) {
              score += moves * 5;
              api.setScore(score);
              setTimeout(() => start(true), 500);
            }
          }
          open = [];
          locked = false;
          render();
          if (matched < 8 && moves <= 0) api.gameOver(score, 'Out of moves!');
        }, 520);
      }
    }

    function start(nextRound = false) {
      if (!nextRound) score = 0;
      matched = 0; moves = nextRound ? 16 : 18; open = []; locked = false;
      deck = [...ICONS, ...ICONS].map(icon => ({ icon, done: false })).sort(() => Math.random() - 0.5);
      api.setScore(score);
      render();
    }

    start(false);
    return {
      restart: () => start(false),
      continueGame: () => { moves += 8; open = []; locked = false; render(); },
      destroy: () => {}
    };
  }

  /* =====================================================
     8. 2048 MINI
     ===================================================== */
  function create2048(container, api) {
    let board = [], score = 0;
    const COLORS = {
      0: 'bg-surface-900 text-transparent border-slate-800',
      2: 'bg-slate-700 text-white border-slate-600',
      4: 'bg-amber-700 text-white border-amber-600',
      8: 'bg-orange-600 text-white border-orange-500',
      16: 'bg-rose-600 text-white border-rose-500',
      32: 'bg-pink-600 text-white border-pink-500',
      64: 'bg-purple-600 text-white border-purple-500',
      128: 'bg-sky-600 text-white border-sky-400',
      256: 'bg-emerald-600 text-white border-emerald-400'
    };

    const root = document.createElement('div');
    root.className = 'w-full max-w-[330px] mx-auto space-y-2.5 select-none';
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-4 gap-2 p-2.5 rounded-2xl bg-surface-950 border border-slate-800 touch-none';
    root.appendChild(grid);
    container.innerHTML = '';
    container.appendChild(root);

    function addTile() {
      const empty = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!board[r][c]) empty.push([r, c]);
      if (empty.length) {
        const [r, c] = empty[Math.floor(Math.random() * empty.length)];
        board[r][c] = Math.random() < 0.85 ? 2 : 4;
      }
    }

    function slideRow(row) {
      let arr = row.filter(Boolean);
      for (let i = 0; i < arr.length - 1; i++) {
        if (arr[i] === arr[i + 1]) { arr[i] *= 2; score += arr[i]; arr.splice(i + 1, 1); }
      }
      while (arr.length < 4) arr.push(0);
      return arr;
    }

    function move(dir) {
      const before = JSON.stringify(board);
      if (dir === 'left') board = board.map(slideRow);
      if (dir === 'right') board = board.map(r => slideRow([...r].reverse()).reverse());
      if (dir === 'up' || dir === 'down') {
        for (let c = 0; c < 4; c++) {
          let col = [0, 1, 2, 3].map(r => board[r][c]);
          col = dir === 'up' ? slideRow(col) : slideRow(col.reverse()).reverse();
          for (let r = 0; r < 4; r++) board[r][c] = col[r];
        }
      }
      if (JSON.stringify(board) !== before) {
        addTile();
        api.setScore(score);
        render();
        if (isStuck()) api.gameOver(score, 'No more moves!');
      }
    }

    function isStuck() {
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        if (!board[r][c]) return false;
        if (c < 3 && board[r][c] === board[r][c + 1]) return false;
        if (r < 3 && board[r][c] === board[r + 1][c]) return false;
      }
      return true;
    }

    function render() {
      grid.innerHTML = '';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const v = board[r][c];
        const cell = document.createElement('div');
        cell.className = `aspect-square rounded-xl border flex items-center justify-center font-extrabold text-lg sm:text-xl ${COLORS[v] || 'bg-yellow-500 text-black border-yellow-300'}`;
        cell.textContent = v || '';
        grid.appendChild(cell);
      }
    }

    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); move('left'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); move('right'); }
      if (e.key === 'ArrowUp') { e.preventDefault(); move('up'); }
      if (e.key === 'ArrowDown') { e.preventDefault(); move('down'); }
    };
    window.addEventListener('keydown', onKey);

    let sx = 0, sy = 0;
    grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    grid.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) move(dx > 0 ? 'right' : 'left');
      else if (Math.abs(dy) > 20) move(dy > 0 ? 'down' : 'up');
    });

    const dpad = document.createElement('div');
    dpad.className = 'grid grid-cols-3 gap-1.5 w-40 mx-auto';
    const dBtn = (txt, d) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'py-2 rounded-lg bg-surface-800 border border-slate-700 text-white text-sm font-bold active:scale-95';
      b.textContent = txt; b.addEventListener('click', () => move(d)); return b;
    };
    dpad.append(document.createElement('div'), dBtn('▲', 'up'), document.createElement('div'));
    dpad.append(dBtn('◀', 'left'), dBtn('▼', 'down'), dBtn('▶', 'right'));
    root.appendChild(dpad);

    function reset() {
      score = 0;
      board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
      addTile(); addTile();
      api.setScore(score);
      render();
    }
    reset();

    return {
      restart: reset,
      continueGame: () => {
        // Clear 4 smallest non-zero tiles so player can continue with exact score
        const tiles = [];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (board[r][c]) tiles.push({ r, c, v: board[r][c] });
        tiles.sort((a, b) => a.v - b.v).slice(0, 4).forEach(t => { board[t.r][t.c] = 0; });
        render();
      },
      destroy: () => window.removeEventListener('keydown', onKey)
    };
  }

  /* =====================================================
     9. WHACK-A-BALL
     ===================================================== */
  function createWhackABall(container, api) {
    let score = 0, lives = 3, timeLeft = 30, active = -1, activeType = 'ball', alive = true, clock = 0, spawn = 0;
    const root = document.createElement('div');
    root.className = 'w-full max-w-[330px] mx-auto space-y-2.5';
    const hud = document.createElement('div');
    hud.className = 'flex items-center justify-between text-xs font-bold bg-surface-850 border border-slate-700 rounded-xl px-3 py-2';
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-3 gap-2.5';
    const holes = [];
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'aspect-square rounded-2xl bg-surface-900 border border-slate-700 text-4xl flex items-center justify-center active:scale-95 transition';
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!alive || i !== active) return;
        if (activeType === 'bomb') {
          lives--;
          if (lives <= 0) { endGame('Hit a bomb!'); return; }
        } else {
          score += activeType === 'star' ? 15 : 5;
          api.setScore(score);
        }
        active = -1;
        render();
      });
      holes.push(b);
      grid.appendChild(b);
    }
    root.append(hud, grid);
    container.innerHTML = '';
    container.appendChild(root);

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
      clock = setInterval(() => {
        if (!alive) return;
        timeLeft--;
        render();
        if (timeLeft <= 0) endGame('Time up!');
      }, 1000);
      spawn = setInterval(() => {
        if (!alive) return;
        active = Math.floor(Math.random() * 9);
        const r = Math.random();
        activeType = r < 0.22 ? 'bomb' : r < 0.36 ? 'star' : 'ball';
        render();
      }, 680);
    }

    function reset(keepScore) {
      if (!keepScore) { score = 0; lives = 3; timeLeft = 30; }
      else { lives = Math.max(lives, 1); timeLeft = Math.max(timeLeft, 15); }
      alive = true; active = -1;
      api.setScore(score);
      render();
      startTimers();
    }
    reset(false);

    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => { clearInterval(clock); clearInterval(spawn); }
    };
  }

  /* =====================================================
     10. COLOR TAP (STROOP REFLEX)
     ===================================================== */
  function createColorTap(container, api) {
    const COLORS = [
      { name: 'RED', hex: '#f43f5e' },
      { name: 'BLUE', hex: '#38bdf8' },
      { name: 'GREEN', hex: '#10b981' },
      { name: 'YELLOW', hex: '#eab308' }
    ];
    let score = 0, alive = true, targetIdx = 0, pct = 100, timer = 0;

    const root = document.createElement('div');
    root.className = 'w-full max-w-[340px] mx-auto space-y-3 text-center';
    const sub = document.createElement('p');
    sub.className = 'text-xs font-semibold text-slate-400';
    sub.textContent = 'Tap the COLOR of the text (not the word!)';
    const barWrap = document.createElement('div');
    barWrap.className = 'w-full h-2.5 rounded-full bg-surface-850 border border-slate-700 overflow-hidden';
    const bar = document.createElement('div');
    bar.className = 'h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75';
    barWrap.appendChild(bar);
    const wordEl = document.createElement('div');
    wordEl.className = 'py-8 rounded-2xl bg-surface-950 border border-slate-800 text-5xl font-black tracking-wider';
    const btns = document.createElement('div');
    btns.className = 'grid grid-cols-2 gap-2.5';
    COLORS.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'py-3.5 rounded-xl font-extrabold text-sm text-white active:scale-95 transition border border-white/15';
      b.style.background = c.hex;
      b.textContent = c.name;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!alive) return;
        if (i === targetIdx) { score += 10; api.setScore(score); nextRound(); }
        else { alive = false; api.gameOver(score, 'Wrong color!'); }
      });
      btns.appendChild(b);
    });
    root.append(sub, barWrap, wordEl, btns);
    container.innerHTML = '';
    container.appendChild(root);

    function nextRound() {
      const wordIdx = Math.floor(Math.random() * 4);
      targetIdx = Math.floor(Math.random() * 4);
      wordEl.textContent = COLORS[wordIdx].name;
      wordEl.style.color = COLORS[targetIdx].hex;
      pct = 100;
    }

    function reset(keepScore) {
      if (!keepScore) score = 0;
      alive = true;
      api.setScore(score);
      nextRound();
      clearInterval(timer);
      timer = setInterval(() => {
        if (!alive) return;
        pct -= 2.2 + Math.min(3.5, score * 0.015);
        bar.style.width = Math.max(0, pct) + '%';
        if (pct <= 0) { alive = false; api.gameOver(score, 'Time ran out!'); }
      }, 65);
    }
    reset(false);

    return {
      restart: () => reset(false),
      continueGame: () => reset(true),
      destroy: () => clearInterval(timer)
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
    { id: 'dodge-rush', icon: '🚗', name: 'Dodge Rush', desc: 'Switch lanes & avoid crashes.', tag: 'Speed', create: createDodgeRush },
    { id: 'space-blaster', icon: '🚀', name: 'Space Blaster', desc: 'Auto-fire & defend your ship.', tag: 'Shooter', create: createSpaceBlaster },
    { id: 'memory-match', icon: '🃏', name: 'Memory Match', desc: 'Match 8 pairs before moves end.', tag: 'Puzzle', create: createMemoryMatch },
    { id: 'mini-2048', icon: '🔢', name: '2048 Mini', desc: 'Merge tiles to reach 2048!', tag: 'Brain', create: create2048 },
    { id: 'whack-a-ball', icon: '🎯', name: 'Whack-a-Ball', desc: 'Fast tap reflex challenge.', tag: 'Reflex', create: createWhackABall },
    { id: 'color-tap', icon: '🎨', name: 'Color Tap', desc: 'Tap the text color fast!', tag: 'Brain', create: createColorTap }
  ];

  let activeGame = null;
  let activeInstance = null;
  let continuesUsed = 0;
  let lastScore = 0;
  let adTimer = 0;

  function renderCatalog() {
    const grid = document.getElementById('gamesCatalogGrid');
    if (!grid) return;
    grid.innerHTML = GAMES.map(g => {
      const best = getBest(g.id);
      return `
        <button type="button" data-game-id="${g.id}" class="game-card text-left bg-surface-850 hover:bg-surface-800 border border-slate-700/80 hover:border-amber-400/60 rounded-2xl p-3 flex flex-col gap-2 active:scale-95 transition">
          <div class="flex items-start justify-between gap-2">
            <div class="w-12 h-12 rounded-xl bg-surface-900 border border-slate-700/80 flex items-center justify-center text-2xl shrink-0">${g.icon}</div>
            <span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">${g.tag}</span>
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

  function launchGame(id) {
    const meta = GAMES.find(g => g.id === id);
    if (!meta) return;
    stopActiveGame();
    activeGame = meta;
    continuesUsed = 0;
    lastScore = 0;

    document.getElementById('gamesCatalogView')?.classList.add('hidden');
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

  function stopActiveGame() {
    if (activeInstance?.destroy) { try { activeInstance.destroy(); } catch {} }
    activeInstance = null;
    activeGame = null;
  }

  function backToCatalog() {
    stopActiveGame();
    document.getElementById('gameStageView')?.classList.add('hidden');
    document.getElementById('gamesCatalogView')?.classList.remove('hidden');
    renderCatalog();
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

    // Mount fresh sandboxed ad iframe (cannot hijack parent clicks)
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
      const donePct = Math.min(100, ((total - left) / total) * 100);
      bar.style.width = donePct + '%';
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
      renderCatalog();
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
      document.getElementById('gamesCatalogView')?.classList.remove('hidden');
    },
    backToCatalog,
    restartActiveGame,
    openRewardedAdModal,
    closeRewardedAdModal,
    claimContinue
  };
})();
