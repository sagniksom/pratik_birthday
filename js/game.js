// ============================================================
// GAME.JS — Flappy Crow
// ============================================================

window.GameModule = (() => {
  let canvas, ctx;
  let state = 'idle'; // idle | playing | dead
  let score = 0;
  let frame = 0;
  let gameSpeed = 3;
  let waveOff = 0;
  let spawnTimer = 0;
  let spawnInterval = 145;
  let pipeSpawnTimer = 0;
  let pipeSpawnInterval = 200;
  let eggCooldown = 0;
  let animId;
  let inputLockedUntil = 0;

  const BASE_SPEED = 2;
  const MAX_SPEED  = 7.5;
  const GRAVITY    = 0.32;
  const JUMP_FORCE = -9.5;
  const EGG_CD    = 45;

  const PIPE_WIDTH = 68;
  const GAP_MIN    = 185;
  const GAP_MAX    = 260;
  const FISH_TRAVEL = () => canvas.width + 220;

  let lakeY = 0;
  let crow  = {};
  let fish  = [];
  let pipes = [];
  let eggs  = [];
  let explosions = [];
  let ripples    = [];
  let particles  = [];
  let clouds     = [];

  // ── Input ─────────────────────────────────────────────────
  const keys = {};
  function onKey(e) {
    if (e.type === 'keydown') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (state === 'idle') {
          if (Date.now() < inputLockedUntil) return;
          startPlaying();
          return;
        }
        if (state === 'playing') { crow.vy = JUMP_FORCE; crow.flap = 0; }
      }
      if (e.code === 'KeyZ' && state === 'playing' && eggCooldown <= 0) {
        eggs.push({ x: crow.x + 10, y: crow.y + 16, vy: 1.5, alive: true });
        eggCooldown = EGG_CD;
      }
    }
    keys[e.code] = e.type === 'keydown';
  }

  // ── Drawing helpers ────────────────────────────────────────
  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, lakeY);
    g.addColorStop(0,   '#090d2a');
    g.addColorStop(0.4, '#0d2060');
    g.addColorStop(0.8, '#1a4aaa');
    g.addColorStop(1,   '#3a7add');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, lakeY);

    // Stars (stable positions via deterministic noise)
    for (let i = 0; i < 80; i++) {
      const sx = (i * 1237 + 47) % canvas.width;
      const sy = (i * 873  + 31) % (lakeY * 0.55);
      const twinkle = 0.5 + 0.5 * Math.sin(frame * 0.04 + i * 2.1);
      ctx.globalAlpha = twinkle * 0.8;
      ctx.fillStyle = '#fff';
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;

    // Moon
    ctx.fillStyle = '#fffce8';
    ctx.beginPath();
    ctx.arc(canvas.width - 110, 70, 38, 0, Math.PI * 2);
    ctx.fill();
    // Moon crescent cutout
    ctx.fillStyle = '#0d2060';
    ctx.beginPath();
    ctx.arc(canvas.width - 95, 58, 34, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    clouds.forEach(c => {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#c0d8ff';
      [0, 25, 50, 20].forEach((ox, i) => {
        ctx.beginPath();
        ctx.arc(c.x + ox, c.y + [0, -14, -8, -20][i], [30, 22, 18, 15][i], 0, Math.PI * 2);
        ctx.fill();
      });
    });
    ctx.globalAlpha = 1;
  }

  function drawLake() {
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    ctx.lineTo(0, lakeY);
    for (let x = 0; x <= canvas.width; x += 4) {
      const y = lakeY
        + Math.sin((x + waveOff) * 0.04) * 7
        + Math.sin((x + waveOff * 1.4) * 0.09) * 3.5
        + Math.sin((x - waveOff * 0.6) * 0.14) * 2;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(canvas.width, canvas.height);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, lakeY, 0, canvas.height);
    g.addColorStop(0,   '#1e7fc4');
    g.addColorStop(0.15,'#1060a0');
    g.addColorStop(1,   '#071828');
    ctx.fillStyle = g;
    ctx.fill();

    // Surface shimmer
    ctx.strokeStyle = 'rgba(120,210,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 4) {
      const y = lakeY
        + Math.sin((x + waveOff) * 0.04) * 7
        + Math.sin((x + waveOff * 1.4) * 0.09) * 3.5;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Moon reflection strip
    const mx = canvas.width - 110;
    const reflG = ctx.createLinearGradient(mx - 30, lakeY, mx + 30, lakeY);
    reflG.addColorStop(0,   'rgba(255,252,200,0)');
    reflG.addColorStop(0.5, 'rgba(255,252,200,0.18)');
    reflG.addColorStop(1,   'rgba(255,252,200,0)');
    ctx.fillStyle = reflG;
    ctx.fillRect(mx - 60 + Math.sin(frame * 0.02) * 15, lakeY, 120, canvas.height - lakeY);
  }

  function drawCrow(x, y, vy, flap) {
    ctx.save();
    ctx.translate(x, y);
    const tilt = Math.max(-0.45, Math.min(0.52, vy * 0.04));
    ctx.rotate(tilt);

    const beat = Math.sin(flap * 0.22) * 14; // wing up/down

    // ── Tail feathers
    ctx.fillStyle = '#141414';
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(-0.12 + i * 0.06);
      ctx.beginPath();
      ctx.ellipse(-26 - i * 2, 2 + i, 4, 14, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ── Body
    ctx.fillStyle = '#1a1a1c';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 14, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Iridescent sheen on body
    const bodySheen = ctx.createRadialGradient(4, -5, 2, 4, -5, 18);
    bodySheen.addColorStop(0, 'rgba(80,80,200,0.35)');
    bodySheen.addColorStop(1, 'rgba(80,80,200,0)');
    ctx.fillStyle = bodySheen;
    ctx.beginPath();
    ctx.ellipse(4, -4, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── Wing (animated flap)
    ctx.save();
    ctx.translate(-4, -2);
    ctx.rotate(beat * 0.055);
    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.ellipse(0, -beat * 0.6, 21, 9, -0.22, 0, Math.PI * 2);
    ctx.fill();
    // Primary feathers
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.ellipse(-15 + i * 5.5, -beat * 0.6 - 7, 2.8, 9, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // ── Head
    ctx.fillStyle = '#1c1c1e';
    ctx.beginPath();
    ctx.arc(18, -10, 12, 0, Math.PI * 2);
    ctx.fill();

    // Head sheen
    const headSheen = ctx.createRadialGradient(14, -14, 2, 14, -14, 10);
    headSheen.addColorStop(0, 'rgba(100,100,220,0.3)');
    headSheen.addColorStop(1, 'rgba(100,100,220,0)');
    ctx.fillStyle = headSheen;
    ctx.beginPath();
    ctx.arc(14, -14, 10, 0, Math.PI * 2);
    ctx.fill();

    // ── Beak
    ctx.fillStyle = '#404040';
    ctx.beginPath();
    ctx.moveTo(28, -13);
    ctx.lineTo(44, -10);
    ctx.lineTo(28, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#606060';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(28, -13);
    ctx.lineTo(44, -10);
    ctx.stroke();

    // ── Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(22, -13, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.arc(23, -13, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(23.6, -13.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFish(f) {
    if (!f.alive) return;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(-1, 1);

    // Tilt with arc direction
    const arcProgress = f.arcProgress || 0;
    const arcRot = Math.cos(arcProgress * Math.PI) * 0.45;
    ctx.rotate(-arcRot);

    const s = f.size;

    // Body
    const bodyG = ctx.createLinearGradient(-s * 1.6, -s * 0.65, -s * 1.6, s * 0.65);
    bodyG.addColorStop(0,   '#7cd4f0');
    bodyG.addColorStop(0.4, '#4aace8');
    bodyG.addColorStop(1,   '#2a7ab8');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.6, s * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = 'rgba(220,240,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.22, s * 1.15, s * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail
    ctx.fillStyle = '#2a7ab8';
    ctx.beginPath();
    ctx.moveTo(-s * 1.6, 0);
    ctx.lineTo(-s * 2.5, -s * 0.85);
    ctx.lineTo(-s * 2.65, 0);
    ctx.lineTo(-s * 2.5, s * 0.85);
    ctx.closePath();
    ctx.fill();

    // Dorsal fin
    ctx.fillStyle = '#3a8fc4';
    ctx.beginPath();
    ctx.moveTo(s * 0.1, -s * 0.65);
    ctx.lineTo(s * 0.35, -s * 1.25);
    ctx.lineTo(s * 0.75, -s * 0.95);
    ctx.lineTo(s * 0.55, -s * 0.65);
    ctx.closePath();
    ctx.fill();

    // Scales
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.7;
    for (let i = -0.9; i < 1.2; i += 0.42) {
      ctx.beginPath();
      ctx.arc(i * s, 0, s * 0.44, -Math.PI * 0.6, -Math.PI * 0.15);
      ctx.stroke();
    }

    // Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s * 0.9, -s * 0.15, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(s * 0.93, -s * 0.15, s * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEgg(e) {
    if (!e.alive) return;
    ctx.save();
    ctx.translate(e.x, e.y);
    const tiltAngle = Math.atan2(e.vy, 0) * 0.3;
    ctx.rotate(tiltAngle);
    ctx.fillStyle = '#f8ead8';
    ctx.strokeStyle = '#d4b890';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sheen
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.ellipse(-2, -4, 2.5, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawExplosion(exp) {
    const p = exp.t / exp.maxT;
    ctx.save();
    ctx.translate(exp.x, exp.y);

    // Egg white splatter
    ctx.globalAlpha = Math.max(0, 1 - p * 1.3);
    ctx.fillStyle = '#fffde8';
    ctx.beginPath();
    ctx.ellipse(0, 8 * p * 2, 40 * p, 22 * p, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a  = (i / 7) * Math.PI * 2;
      const pr = 28 * p * (0.75 + 0.25 * Math.sin(i * 3 + exp.t * 0.4));
      ctx.beginPath();
      ctx.arc(Math.cos(a) * pr, Math.sin(a) * pr, 9 * p, 0, Math.PI * 2);
      ctx.fill();
    }

    // Yolk
    if (p < 0.65) {
      const ys = 15 * (1 - p * 0.4);
      ctx.globalAlpha = Math.pow(1 - p / 0.65, 0.5);
      ctx.fillStyle = '#ffcc00';
      ctx.beginPath();
      ctx.arc(0, 4, ys, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9900';
      ctx.beginPath();
      ctx.arc(-3, 1, ys * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Burst rays
    ctx.globalAlpha = Math.max(0, 0.9 - p * 1.2);
    ctx.strokeStyle = '#ffaa00';
    ctx.lineWidth   = 3.5 * (1 - p);
    for (let i = 0; i < 12; i++) {
      const a  = (i / 12) * Math.PI * 2 + exp.t * 0.08;
      const r1 = 18 * p;
      const r2 = (45 + exp.t * 2.5) * p;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }

    // Label
    if (p < 0.45) {
      ctx.globalAlpha = 1 - p / 0.45;
      ctx.fillStyle = '#ff5500';
      ctx.font = 'bold 19px "Bangers", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.strokeText('EGG-SPLOSION!', 0, -32 - p * 50);
      ctx.fillText('EGG-SPLOSION!', 0, -32 - p * 50);
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawRipple(r) {
    const a = 1 - r.t / r.maxT;
    ctx.save();
    ctx.globalAlpha = a * 0.6;
    ctx.strokeStyle = '#88ddff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.t * 2.5, r.t * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticle(p) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawReedColumn(x, y, w, h, fromTop) {
    if (h <= 0) return;

    const bodyG = ctx.createLinearGradient(x, 0, x + w, 0);
    bodyG.addColorStop(0,   '#1a5c28');
    bodyG.addColorStop(0.35,'#2d8a42');
    bodyG.addColorStop(0.65,'#3aad55');
    bodyG.addColorStop(1,   '#1e6b32');
    ctx.fillStyle = bodyG;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = 'rgba(180,255,200,0.12)';
    ctx.fillRect(x + w * 0.25, y, w * 0.18, h);

    ctx.fillStyle = fromTop ? '#174d22' : '#0f5530';
    ctx.fillRect(x - 3, fromTop ? y + h - 10 : y, w + 6, 10);

    ctx.strokeStyle = 'rgba(10,40,18,0.35)';
    ctx.lineWidth = 2;
    for (let ry = y + 14; ry < y + h - 8; ry += 22) {
      ctx.beginPath();
      ctx.moveTo(x + 4, ry);
      ctx.lineTo(x + w - 4, ry);
      ctx.stroke();
    }

    if (!fromTop) {
      ctx.fillStyle = '#6b4226';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y - 8, w * 0.35, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2d18';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y - 8, w * 0.22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPipeTop(p) {
    drawReedColumn(p.x, 0, p.width, p.gapY, true);
  }

  function drawPipeBottom(p) {
    drawReedColumn(p.x, p.gapY + p.gapSize, p.width, lakeY - (p.gapY + p.gapSize), false);
  }

  function drawHUD() {
    document.getElementById('score-display').textContent = `Score: ${score}`;
    document.getElementById('speed-display').textContent = `Speed: ${gameSpeed.toFixed(1)}x`;
  }

  // ── Spawn ──────────────────────────────────────────────────
  function spawnFish() {
    const size = 14 + Math.random() * 14;
    const startX = canvas.width + 80;
    fish.push({
      x: startX,
      startX,
      y: lakeY,
      size,
      arcHeight: 90 + Math.random() * 200,
      alive: true,
    });
  }

  function spawnPipe() {
    const gapSize = GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN);
    const maxGapTop = lakeY - gapSize - 100;
    const gapY = 70 + Math.random() * Math.max(40, maxGapTop - 70);
    pipes.push({
      x: canvas.width + PIPE_WIDTH,
      gapY,
      gapSize,
      width: PIPE_WIDTH,
      scored: false,
    });
  }

  function spawnCloud() {
    clouds.push({ x: canvas.width + 80, y: 40 + Math.random() * (lakeY * 0.35) });
  }

  // ── Update ─────────────────────────────────────────────────
  function update() {
    if (state !== 'playing') return;
    frame++;
    waveOff += gameSpeed * 0.75;

    // Speed up over time
    gameSpeed = Math.min(MAX_SPEED, BASE_SPEED + frame * 0.0005);

    // Decrease spawn interval (more hazards over time)
    spawnInterval = Math.max(90, 210 - Math.floor(frame / 350));
    pipeSpawnInterval = Math.max(115, 220 - Math.floor(frame / 400));

    // Crow
    crow.vy   += GRAVITY;
    crow.y    += crow.vy;
    crow.flap += 1;

    if (crow.y < 18) { crow.y = 18; crow.vy = Math.max(0, crow.vy); }
    if (crow.y > lakeY - 22) { die(); return; }

    // Egg cooldown
    if (eggCooldown > 0) eggCooldown--;

    // Fish — arc tied to horizontal travel so they cross the full screen
    fish.forEach(f => {
      if (!f.alive) return;
      f.x -= gameSpeed;
      const travelDist = FISH_TRAVEL();
      const arcProgress = Math.min(1, Math.max(0, (f.startX - f.x) / travelDist));
      f.arcProgress = arcProgress;
      f.y = lakeY - Math.sin(arcProgress * Math.PI) * f.arcHeight;
      if (f.x < -120) {
        if (arcProgress > 0.85) {
          ripples.push({ x: f.x + 60, y: lakeY, t: 0, maxT: 22 });
        }
        f.alive = false;
      }
    });

    // Pipes
    pipes.forEach(p => {
      p.x -= gameSpeed;

      if (!p.scored && crow.x > p.x + p.width) {
        p.scored = true;
        score += 5;
      }
    });
    pipes = pipes.filter(p => p.x + p.width > -40);

    // Eggs
    eggs.forEach(e => {
      if (!e.alive) return;
      e.vy += 0.55;
      e.y  += e.vy;
      if (e.y > lakeY + 8) {
        ripples.push({ x: e.x, y: lakeY, t: 0, maxT: 18 });
        e.alive = false;
      }
    });

    // Egg vs Fish collision
    eggs.forEach(e => {
      if (!e.alive) return;
      fish.forEach(f => {
        if (!f.alive || f.arcProgress < 0.04 || f.arcProgress > 0.96) return;
        if (Math.abs(e.x - f.x) < f.size * 1.9 && Math.abs(e.y - f.y) < f.size) {
          explosions.push({ x: f.x, y: f.y, t: 0, maxT: 52 });
          // Particle burst
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 2 + Math.random() * 4;
            particles.push({
              x: f.x, y: f.y,
              vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2,
              r: 2 + Math.random() * 3,
              color: ['#ffcc00','#ff8800','#fff8a0','#ff4400'][Math.floor(Math.random() * 4)],
              alpha: 1,
            });
          }
          f.alive = false;
          e.alive = false;
          score += 50;
        }
      });
    });

    // Crow vs Fish collision
    const cCx = crow.x + 10, cCy = crow.y;
    const cW = 50, cH = 24;
    for (const f of fish) {
      if (!f.alive || f.arcProgress < 0.08 || f.arcProgress > 0.92) continue;
      if (
        Math.abs(cCx - f.x) < (cW / 2 + f.size * 1.5) &&
        Math.abs(cCy - f.y) < (cH / 2 + f.size * 0.65)
      ) { die(); return; }
    }

    // Crow vs Pipe collision
    const crowLeft = crow.x - 12;
    const crowRight = crow.x + 38;
    const crowTop = crow.y - 22;
    const crowBottom = crow.y + 18;
    for (const p of pipes) {
      if (crowRight <= p.x || crowLeft >= p.x + p.width) continue;
      if (crowTop < p.gapY || crowBottom > p.gapY + p.gapSize) {
        die();
        return;
      }
    }

    // Survival score (1/sec)
    if (frame % 60 === 0) score++;

    // Spawn fish & pipes
    spawnTimer++;
    if (spawnTimer >= spawnInterval) { spawnFish(); spawnTimer = 0; }

    pipeSpawnTimer++;
    if (pipeSpawnTimer >= pipeSpawnInterval) { spawnPipe(); pipeSpawnTimer = 0; }

    // Clouds
    if (frame % 220 === 0) spawnCloud();
    clouds.forEach(c => { c.x -= gameSpeed * 0.18; });
    clouds = clouds.filter(c => c.x > -150);

    // Expire particles
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.15;
      p.vx *= 0.96; p.vy *= 0.96;
      p.alpha -= 0.025;
    });
    particles = particles.filter(p => p.alpha > 0);

    // Expire explosions / ripples
    explosions.forEach(e => e.t++);
    explosions = explosions.filter(e => e.t < e.maxT);
    ripples.forEach(r => r.t++);
    ripples = ripples.filter(r => r.t < r.maxT);
    fish  = fish.filter(f => f.alive || f.x > -80);
    eggs  = eggs.filter(e => e.alive);
  }

  // ── Draw frame ─────────────────────────────────────────────
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawSky();

    pipes.forEach(drawPipeTop);

    // Fish above water
    fish.forEach(f => { if (f.y < lakeY + 5) drawFish(f); });

    eggs.forEach(drawEgg);
    explosions.forEach(drawExplosion);
    particles.forEach(drawParticle);

    drawLake();
    pipes.forEach(drawPipeBottom);
    ripples.forEach(drawRipple);

    if (state !== 'dead' || frame % 4 < 2) {
      drawCrow(crow.x, crow.y, crow.vy, crow.flap);
    }

    drawHUD();
  }

  function loop() {
    update();
    draw();
    animId = requestAnimationFrame(loop);
  }

  // ── State transitions ──────────────────────────────────────
  function startPlaying() {
    state = 'playing';
    crow.vy = JUMP_FORCE;
    crow.flap = 0;
    document.getElementById('start-prompt').style.display = 'none';
  }

  function die() {
    state = 'dead';
    document.getElementById('final-score-text').textContent = `Final Score: ${score}`;
    document.getElementById('game-over-overlay').classList.remove('hidden');
  }

  // ── Public API ─────────────────────────────────────────────
  return {
    init() {
      canvas = document.getElementById('game-canvas');
      ctx    = canvas.getContext('2d');
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
      lakeY = canvas.height - Math.floor(canvas.height * 0.22);

      // Reset state
      state = 'idle';
      score = 0;
      frame = 0;
      gameSpeed = BASE_SPEED;
      spawnTimer = 0;
      spawnInterval = 210;
      pipeSpawnTimer = 60;
      pipeSpawnInterval = 220;
      eggCooldown = 0;
      waveOff = 0;
      inputLockedUntil = Date.now() + 350;
      fish = []; pipes = []; eggs = []; explosions = []; ripples = []; particles = [];
      clouds = [{ x: canvas.width * 0.3, y: 60 }, { x: canvas.width * 0.7, y: 90 }];

      crow = { x: 150, y: lakeY / 2, vy: 0, flap: 0, alive: true };

      document.getElementById('start-prompt').style.display = 'block';
      document.getElementById('game-over-overlay').classList.add('hidden');

      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKey);
      document.addEventListener('keydown', onKey);
      document.addEventListener('keyup', onKey);

      cancelAnimationFrame(animId);
      loop();
    }
  };
})();
