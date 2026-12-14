/* Tiny symbols that keep changing. Modes: drift (default), rain, plasma, off. */
(function () {
  const cv = document.getElementById('bg'), btn = document.getElementById('bgBtn');
  if (!cv) return;
  const g = cv.getContext('2d');
  const CH = '+*=:-#%~/\\|<>^';
  const MODES = ['drift', 'rain', 'plasma', 'off'];
  let mode = 'drift', cw = 16, chh = 20, cols = 0, rows = 0, ch = [], ph = [], drops = [], last = 0, t = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { const s = localStorage.getItem('bgMode2'); if (MODES.includes(s)) mode = s; } catch (e) {}
  const rnd = () => CH[(Math.random() * CH.length) | 0];

  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * d; cv.height = innerHeight * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    cols = Math.ceil(innerWidth / cw); rows = Math.ceil(innerHeight / chh);
    const n = cols * rows;
    ch = Array.from({ length: n }, rnd);
    ph = Array.from({ length: n }, () => Math.random() < 0.035 ? Math.random() : -1); // -1 = empty cell
    drops = Array.from({ length: cols }, () => Math.random() * rows);
    draw();
  }

  function draw() {
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (mode === 'off') return;
    g.font = '12px "Departure Mono", ui-monospace, monospace'; g.textBaseline = 'top';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x; let a = 0;
      if (mode === 'drift') { if (ph[i] < 0) continue; a = 0.55 * Math.sin(Math.PI * ph[i]); }
      else if (mode === 'rain') { const d = (drops[x] - y + rows) % rows; a = d < 1 ? 0.8 : d < 12 ? 0.4 * (1 - d / 12) : 0; }
      else { const v = Math.sin(x * 0.18 + t) + Math.sin(y * 0.24 - t * 0.8) + Math.sin((x + y) * 0.1 + t * 0.5); a = 0.03 + 0.22 * (v + 3) / 6; }
      if (a < 0.02) continue;
      g.fillStyle = 'rgba(174,208,255,' + a.toFixed(3) + ')';
      g.fillText(ch[i], x * cw + 3, y * chh + 3);
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (mode === 'off' || document.hidden || now - last < 80) return;
    last = now; t += 0.07;
    if (mode === 'drift') {
      for (let i = 0; i < ph.length; i++) if (ph[i] >= 0) {
        ph[i] += 0.025;
        if (ph[i] >= 1) { ph[i] = -1; const j = (Math.random() * ph.length) | 0; if (ph[j] < 0) { ph[j] = 0; ch[j] = rnd(); } }
      }
      if (Math.random() < 0.3) ch[(Math.random() * ch.length) | 0] = rnd();
    } else if (mode === 'rain') {
      for (let n = 0; n < ch.length / 15; n++) ch[(Math.random() * ch.length) | 0] = rnd();
      for (let x = 0; x < cols; x++) drops[x] = (drops[x] + 0.3 + (x % 5) * 0.12) % rows;
    } else for (let n = 0; n < ch.length / 15; n++) ch[(Math.random() * ch.length) | 0] = rnd();
    draw();
  }

  function setMode(m) {
    mode = m; try { localStorage.setItem('bgMode2', m); } catch (e) {}
    if (btn) btn.textContent = 'bg: ' + m;
    draw();
  }
  if (btn) btn.addEventListener('click', () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]));
  addEventListener('resize', size);
  size(); setMode(reduce ? 'off' : mode);
  requestAnimationFrame(tick);
})();
