/* Background of tiny glyphs that keep changing. Modes: rain, stars, plasma, off. */
(function () {
  const cv = document.getElementById('bg'), btn = document.getElementById('bgBtn');
  if (!cv) return;
  const g = cv.getContext('2d');
  const CH = '01+*:;=<>/\\|#%&$@?!~^abcdefxz{}[]';
  const MODES = ['rain', 'stars', 'plasma', 'off'];
  let mode = 'rain', cw = 14, chh = 18, cols = 0, rows = 0, cells = [], drops = [], last = 0, t = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { const s = localStorage.getItem('bgMode'); if (MODES.includes(s)) mode = s; } catch (e) {}
  const rnd = () => CH[(Math.random() * CH.length) | 0];

  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * d; cv.height = innerHeight * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    cols = Math.ceil(innerWidth / cw); rows = Math.ceil(innerHeight / chh);
    cells = Array.from({ length: cols * rows }, rnd);
    drops = Array.from({ length: cols }, () => Math.random() * rows);
    g.font = '12px "IBM Plex Mono", ui-monospace, monospace'; g.textBaseline = 'top';
    draw();
  }

  function draw() {
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (mode === 'off') return;
    g.font = '12px "IBM Plex Mono", ui-monospace, monospace';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x; let a = 0;
      if (mode === 'rain') {
        const d = (drops[x] - y + rows) % rows; // distance behind the head
        a = d < 1 ? 0.9 : d < 14 ? 0.5 * (1 - d / 14) : 0.05;
      } else if (mode === 'stars') {
        a = 0.04 + 0.3 * Math.max(0, Math.sin(t * 0.8 + (x * 12.9898 + y * 78.233) % 6.28)) ** 6;
      } else {
        const v = Math.sin(x * 0.18 + t) + Math.sin(y * 0.24 - t * 0.8) + Math.sin((x + y) * 0.1 + t * 0.5);
        a = 0.04 + 0.3 * (v + 3) / 6;
      }
      g.fillStyle = 'rgba(174,243,62,' + a.toFixed(3) + ')';
      g.fillText(cells[i], x * cw + 2, y * chh + 2);
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (mode === 'off' || document.hidden || now - last < 70) return;
    last = now; t += 0.07;
    for (let n = 0; n < cells.length / 12; n++) cells[(Math.random() * cells.length) | 0] = rnd(); // symbols change
    if (mode === 'rain') for (let x = 0; x < cols; x++) drops[x] = (drops[x] + 0.3 + (x % 5) * 0.12) % rows;
    draw();
  }

  function setMode(m) {
    mode = m; try { localStorage.setItem('bgMode', m); } catch (e) {}
    if (btn) btn.textContent = 'bg: ' + m;
    document.body.classList.toggle('bg-off', m === 'off');
    draw();
  }
  if (btn) btn.addEventListener('click', () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]));
  addEventListener('resize', size);
  size(); setMode(reduce ? 'off' : mode);
  requestAnimationFrame(tick);
})();
