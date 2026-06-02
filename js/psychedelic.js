// ============================================================
// PSYCHEDELIC.JS — Plasma field start screen animation
// ============================================================

(function () {
  const canvas = document.getElementById('psychedelic-canvas');
  const ctx = canvas.getContext('2d');

  const SCALE = 4; // render at 1/4 resolution for performance
  let W, H;
  let t = 0;
  let animId;

  function resize() {
    W = Math.ceil(window.innerWidth / SCALE);
    H = Math.ceil(window.innerHeight / SCALE);
    canvas.width = W;
    canvas.height = H;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
      const k = (n + h * 12) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  function draw() {
    const imageData = ctx.createImageData(W, H);
    const data = imageData.data;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const nx = (x / W - 0.5) * 2.4;
        const ny = (y / H - 0.5) * 2.4;
        const r  = Math.sqrt(nx * nx + ny * ny);
        const theta = Math.atan2(ny, nx);

        // Classic plasma: combination of sine waves
        const v =
          Math.sin(nx * 4 + t) +
          Math.cos(ny * 4 - t * 1.1) +
          Math.sin(r * 7 - t * 2) +
          Math.cos(theta * 6 + t * 0.7) +
          Math.sin((nx + ny) * 3 + t * 0.5) * 0.5;

        // Map -3..3 → 0..1 hue
        const hue = ((v + 3.5) / 7 + t * 0.07) % 1;
        const sat = 1;
        const lit = 0.42 + Math.sin(v + t) * 0.08;

        const [red, green, blue] = hslToRgb(hue, sat, lit);
        const i = (y * W + x) * 4;
        data[i]     = red;
        data[i + 1] = green;
        data[i + 2] = blue;
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
    t += 0.025;
  }

  function loop() {
    draw();
    animId = requestAnimationFrame(loop);
  }

  // Only run while the start screen is visible
  const observer = new MutationObserver(() => {
    const screen = document.getElementById('screen-start');
    if (screen.classList.contains('active')) {
      if (!animId) loop();
    } else {
      cancelAnimationFrame(animId);
      animId = null;
    }
  });

  observer.observe(document.getElementById('screen-start'), { attributes: true });

  window.addEventListener('resize', () => {
    resize();
  });

  resize();
  loop(); // start immediately
})();
