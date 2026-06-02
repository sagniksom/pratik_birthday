// ============================================================
// BIRTHDAY.JS — Diet Coke cake, mic detection, fireworks
// ============================================================

window.BirthdayModule = (() => {
  let cakeCanvas, cakeCtx;
  let fwCanvas, fwCtx;
  let animId;
  let frameT = 0;

  // Candles: 6 total
  const NUM_CANDLES = 6;
  const candleColors = ['#ff4466','#ffaa00','#44ddff','#ff66cc','#aaff44','#ff8844'];
  let candlesAlive = [];

  // Mic
  let analyser = null;
  let micData  = null;
  let blowProgress = 0;
  const BLOW_THRESHOLD   = 52;  // volume level 0-255
  const BLOW_FRAMES_NEED = 18;  // sustained frames needed to blow a candle

  // Fireworks
  let fireworks = [];
  let fwActive  = false;
  const FW_COLORS = ['#ff4466','#ffcc00','#00ffee','#ff88ff','#aaffaa','#ffaa44','#fff'];

  // Cake geometry (computed on init)
  let cakeW, cakeH, cakeCx, cakeCy;

  // ── Cake drawing ───────────────────────────────────────────
  function roundRectFill(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawTier(ctx, cx, topY, w, h, tier) {
    const x = cx - w / 2;
    const isRed = tier % 2 === 0;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx + 5, topY + h + 6, w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main body
    ctx.fillStyle = isRed ? '#e31837' : '#c8c8cc';
    roundRectFill(ctx, x, topY, w, h, 10);

    // Horizontal stripe like a Diet Coke can
    if (isRed) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, topY + h * 0.15, w, h * 0.08);
      ctx.fillStyle = '#e31837';
      ctx.fillRect(x, topY + h * 0.17, w, h * 0.04);

      ctx.fillStyle = '#fff';
      ctx.fillRect(x, topY + h * 0.7, w, h * 0.06);
    } else {
      // Silver tier: red accent stripe
      ctx.fillStyle = '#e31837';
      ctx.fillRect(x, topY + h * 0.2, w, h * 0.07);
      ctx.fillStyle = '#c8c8cc';
      ctx.fillRect(x, topY + h * 0.22, w, h * 0.03);
    }

    // "Diet Coke" text
    const fontSize = Math.max(14, Math.floor(h * 0.28));
    ctx.font = `bold ${fontSize}px 'Bangers', Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isRed ? '#fff' : '#e31837';
    ctx.fillText('Diet Coke', cx, topY + h * 0.5);
    ctx.font = `${Math.floor(fontSize * 0.45)}px 'Bangers', Impact, sans-serif`;
    ctx.fillStyle = isRed ? 'rgba(255,255,255,0.7)' : 'rgba(200,0,50,0.7)';
    ctx.fillText('SUGAR FREE', cx, topY + h * 0.76);

    // Frosting drips on sides
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 6; i++) {
      const dx = x + 12 + i * (w - 24) / 5 + Math.sin(i * 1.7) * 5;
      const dh = 8 + Math.sin(i * 2.3) * 5;
      ctx.beginPath();
      ctx.ellipse(dx, topY + dh, 6, dh, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Frosting on top
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(x, topY + 5);
    for (let px = 0; px <= w; px += 8) {
      const py = topY - 4 + Math.sin(px * 0.35) * 5 + Math.cos(px * 0.6) * 3;
      ctx.lineTo(x + px, py);
    }
    ctx.lineTo(x + w, topY + 5);
    ctx.lineTo(x, topY + 5);
    ctx.closePath();
    ctx.fill();

    // Rim shine
    const rimG = ctx.createLinearGradient(x, topY, x + w, topY);
    rimG.addColorStop(0,   'rgba(255,255,255,0)');
    rimG.addColorStop(0.4, 'rgba(255,255,255,0.2)');
    rimG.addColorStop(1,   'rgba(255,255,255,0)');
    ctx.fillStyle = rimG;
    ctx.fillRect(x, topY, w, h * 0.3);
  }

  function drawFlame(ctx, x, y, t, seed, alive) {
    if (!alive) return;
    const flicker = Math.sin(t * 0.18 + seed) * 4 + Math.cos(t * 0.31 + seed * 2) * 2;
    const h = 20 + flicker;
    const sway = Math.sin(t * 0.12 + seed) * 2.5;

    // Outer flame
    ctx.fillStyle = '#ff7700';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 7 + sway, y - h * 0.35, x - 8 + sway, y - h * 0.7, x + sway, y - h);
    ctx.bezierCurveTo(x + 8 + sway, y - h * 0.7, x + 7 + sway, y - h * 0.35, x, y);
    ctx.fill();

    // Middle flame
    ctx.fillStyle = '#ffdd00';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 4 + sway, y - h * 0.35, x - 5 + sway, y - h * 0.65, x + sway, y - h * 0.9);
    ctx.bezierCurveTo(x + 5 + sway, y - h * 0.65, x + 4 + sway, y - h * 0.35, x, y);
    ctx.fill();

    // Core
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath();
    ctx.arc(x + sway, y - h * 0.38, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Glow
    const glowG = ctx.createRadialGradient(x + sway, y - h * 0.5, 0, x + sway, y - h * 0.5, 18);
    glowG.addColorStop(0, 'rgba(255,180,0,0.35)');
    glowG.addColorStop(1, 'rgba(255,180,0,0)');
    ctx.fillStyle = glowG;
    ctx.beginPath();
    ctx.arc(x + sway, y - h * 0.5, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCandle(ctx, x, y, idx, alive) {
    const h = 30;
    const w = 8;

    // Wax body
    ctx.fillStyle = candleColors[idx];
    ctx.fillRect(x - w / 2, y - h, w, h);

    // Wax drips
    ctx.fillStyle = candleColors[idx];
    const d1 = 6 + Math.sin(idx * 1.1) * 3;
    ctx.beginPath();
    ctx.arc(x + 3, y - h + d1, 3, 0, Math.PI * 2);
    ctx.fill();

    // Wick
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x, y - h - 5);
    ctx.stroke();

    // Blown out smoke
    if (!alive) {
      ctx.strokeStyle = 'rgba(200,200,200,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - h - 5);
      for (let i = 0; i < 3; i++) {
        const sx = x + Math.sin(frameT * 0.08 + i * 2.1 + idx) * 5;
        ctx.lineTo(sx, y - h - 5 - i * 10 - 5);
      }
      ctx.stroke();
    } else {
      drawFlame(ctx, x, y - h - 5, frameT, idx * 1.8, true);
    }
  }

  function drawCake() {
    cakeCtx.clearRect(0, 0, cakeCanvas.width, cakeCanvas.height);
    const ctx = cakeCtx;

    const tiers = [
      { w: 220, h: 90 },
      { w: 155, h: 75 },
      { w: 95,  h: 58 },
    ];

    let bottomY = cakeCy + 105;

    tiers.forEach((tier, i) => {
      drawTier(ctx, cakeCx, bottomY - tier.h, tier.w, tier.h, i);
      bottomY -= tier.h;
    });

    // Candles on top tier
    const topW   = tiers[2].w;
    const topTierTop = cakeCy + 105 - tiers[0].h - tiers[1].h - tiers[2].h;
    const candleY = topTierTop - 2;
    for (let i = 0; i < NUM_CANDLES; i++) {
      const cx = cakeCx - topW / 2 + 14 + i * (topW - 28) / (NUM_CANDLES - 1);
      drawCandle(ctx, cx, candleY, i, candlesAlive[i]);
    }
  }

  // ── Fireworks ──────────────────────────────────────────────
  class Firework {
    constructor() {
      this.x = fwCanvas.width * (0.15 + Math.random() * 0.7);
      this.y = fwCanvas.height;
      this.tx = fwCanvas.width * (0.1 + Math.random() * 0.8);
      this.ty = fwCanvas.height * (0.1 + Math.random() * 0.4);
      const dist = Math.sqrt((this.tx - this.x) ** 2 + (this.ty - this.y) ** 2);
      const speed = 14 + Math.random() * 6;
      this.vx = (this.tx - this.x) / dist * speed;
      this.vy = (this.ty - this.y) / dist * speed;
      this.color = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
      this.exploded = false;
      this.parts    = [];
      this.trail    = [];
      this.dead     = false;
    }
    update() {
      if (this.exploded) {
        this.parts.forEach(p => {
          p.x += p.vx; p.y += p.vy;
          p.vy += 0.09;
          p.vx *= 0.97; p.vy *= 0.97;
          p.a -= p.da;
        });
        this.parts = this.parts.filter(p => p.a > 0);
        if (this.parts.length === 0) this.dead = true;
      } else {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 10) this.trail.shift();
        this.x += this.vx;
        this.y += this.vy;
        if (this.y <= this.ty || Math.abs(this.y - this.ty) < 12) this.burst();
      }
    }
    burst() {
      this.exploded = true;
      const n = 80 + Math.floor(Math.random() * 50);
      for (let i = 0; i < n; i++) {
        const a  = (i / n) * Math.PI * 2;
        const sp = 2.5 + Math.random() * 5;
        const isGlitter = Math.random() < 0.2;
        this.parts.push({
          x: this.x, y: this.y,
          vx: Math.cos(a) * sp * (isGlitter ? 0.3 : 1),
          vy: Math.sin(a) * sp * (isGlitter ? 0.3 : 1) - (isGlitter ? 0 : 1),
          r: isGlitter ? 2 : (1 + Math.random() * 2),
          a: 1,
          da: 0.01 + Math.random() * 0.012,
          color: isGlitter ? '#fff' : this.color,
        });
      }
    }
    draw(ctx) {
      if (this.exploded) {
        this.parts.forEach(p => {
          ctx.globalAlpha = p.a;
          ctx.fillStyle   = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        this.trail.forEach((t, i) => {
          ctx.globalAlpha = (i / this.trail.length) * 0.5;
          ctx.fillStyle   = this.color;
          ctx.beginPath();
          ctx.arc(t.x, t.y, 2, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.fillStyle   = '#fff';
        ctx.beginPath();
        ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function launchFirework() {
    fireworks.push(new Firework());
  }

  function drawFireworks() {
    fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
    fireworks.forEach(fw => { fw.update(); fw.draw(fwCtx); });
    fireworks = fireworks.filter(fw => !fw.dead);
  }

  // ── Microphone ─────────────────────────────────────────────
  async function enableMic() {
    document.getElementById('mic-status').textContent = 'Requesting mic...';
    try {
      // Chrome requires user gesture before AudioContext — button click satisfies this
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') await audioCtx.resume();

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.35;
      audioCtx.createMediaStreamSource(stream).connect(analyser);
      micData = new Uint8Array(analyser.frequencyBinCount);

      document.getElementById('mic-status').textContent = 'Mic ready! Blow hard!';
      document.getElementById('enable-mic-btn').style.display = 'none';
    } catch (err) {
      document.getElementById('mic-status').textContent = 'Mic blocked — use Skip button below';
      console.warn('Mic error:', err);
    }
  }

  function getVolume() {
    if (!analyser || !micData) return 0;
    analyser.getByteFrequencyData(micData);
    let sum = 0;
    for (let i = 0; i < micData.length; i++) sum += micData[i];
    return sum / micData.length;
  }

  function blowCandle() {
    for (let i = candlesAlive.length - 1; i >= 0; i--) {
      if (candlesAlive[i]) { candlesAlive[i] = false; return true; }
    }
    return false;
  }

  function allOut() {
    return candlesAlive.every(a => !a);
  }

  function celebrate() {
    fwActive = true;
    document.getElementById('blow-section').classList.add('hidden');
    document.getElementById('final-message').classList.remove('hidden');
  }

  // ── Main loop ──────────────────────────────────────────────
  function loop() {
    frameT++;
    drawCake();

    // Volume meter
    const vol = getVolume();
    const pct = Math.min(100, (vol / 255) * 100 * 2.2);
    document.getElementById('mic-meter-bar').style.width = pct + '%';

    // Detect blow
    if (vol > BLOW_THRESHOLD && !allOut()) {
      blowProgress++;
      if (blowProgress >= BLOW_FRAMES_NEED) {
        blowProgress = 0;
        const blew = blowCandle();
        if (blew && allOut()) {
          setTimeout(celebrate, 600);
        }
      }
    } else {
      blowProgress = Math.max(0, blowProgress - 2);
    }

    // Fireworks
    if (fwActive) {
      if (frameT % 28 === 0) launchFirework();
      drawFireworks();
    }

    animId = requestAnimationFrame(loop);
  }

  // ── Public API ─────────────────────────────────────────────
  return {
    init() {
      cakeCanvas = document.getElementById('cake-canvas');
      cakeCtx    = cakeCanvas.getContext('2d');
      fwCanvas   = document.getElementById('fireworks-canvas');
      fwCtx      = fwCanvas.getContext('2d');

      // Size canvases
      fwCanvas.width  = window.innerWidth;
      fwCanvas.height = window.innerHeight;

      const maxW = Math.min(window.innerWidth * 0.7, 500);
      cakeCanvas.width  = maxW;
      cakeCanvas.height = maxW * 0.85;
      cakeCx = cakeCanvas.width  / 2;
      cakeCy = cakeCanvas.height / 2 + 20;

      // Reset state
      candlesAlive = Array(NUM_CANDLES).fill(true);
      analyser     = null;
      micData      = null;
      blowProgress = 0;
      fireworks    = [];
      fwActive     = false;
      frameT       = 0;

      document.getElementById('blow-section').classList.remove('hidden');
      document.getElementById('final-message').classList.add('hidden');
      document.getElementById('enable-mic-btn').style.display = 'inline-block';
      document.getElementById('mic-status').textContent = '';

      // Button handlers (safe to re-attach with { once: true })
      document.getElementById('enable-mic-btn').addEventListener('click', enableMic, { once: true });

      document.getElementById('skip-blow-btn').addEventListener('click', () => {
        // Click blows one candle at a time; hold to go fast
        blowCandle();
        if (allOut()) setTimeout(celebrate, 600);
      });

      cancelAnimationFrame(animId);
      loop();
    }
  };
})();
