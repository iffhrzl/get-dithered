(function () {
  'use strict';
  const D = window.Dither;
  const $ = (id) => document.getElementById(id);
  const radio = (name) => document.querySelector(`input[name="${name}"]:checked`).value;

  const PALETTES = [
    { id: 'ink', name: 'Ink on paper', colours: ['#19163f', '#f4f5fa'] },
    { id: 'mono', name: 'Black and white', colours: ['#000000', '#ffffff'] },
    { id: 'riso', name: 'Riso blue', colours: ['#2330b8', '#ffd9e6'] },
    { id: 'night', name: 'Pink at night', colours: ['#1d1446', '#ff7ab0'] },
    { id: 'pocket', name: 'Pocket green', colours: ['#0f380f', '#306230', '#8bac0f', '#d5e68a'] },
    { id: 'grey', name: 'Four greys', colours: ['#111111', '#5c5c5c', '#a8a8a8', '#f5f5f5'] },
    { id: 'press', name: 'Eight-colour press', mode: 'color', colours: ['#000000', '#ffffff', '#00a5e0', '#e5007e', '#ffe000', '#e4312b', '#009a4e', '#2b2e8c'] },
  ];

  const view = $('view');
  const viewCtx = view.getContext('2d');
  const source = document.createElement('canvas');
  const sourceCtx = source.getContext('2d', { willReadFrequently: true });

  let image = null;        // current picture (canvas or img)
  let algorithm = 'atkinson';
  let paletteId = 'ink';   // 'custom' once a colour picker is used
  let result = null;       // last ImageData, at dither resolution
  let textBox = null;      // text bounds in dither pixels, for dragging
  let comparing = false;
  let queued = false;

  /* A drawn sample, so the tool has something to show with no downloads. */
  function makeSample() {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 900;
    const g = c.getContext('2d');
    const fill = (style, draw) => { g.fillStyle = style; g.beginPath(); draw(); g.fill(); };
    const linear = (y0, y1, a, b) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, a); l.addColorStop(1, b); return l; };
    fill(linear(0, 700, '#121038', '#e8c4d8'), () => g.rect(0, 0, 1200, 700));
    fill(linear(700, 900, '#8f86ad', '#1c1840'), () => g.rect(0, 700, 1200, 200));
    const shade = g.createRadialGradient(720, 790, 10, 720, 790, 330);
    shade.addColorStop(0, 'rgba(10,8,35,.85)'); shade.addColorStop(1, 'rgba(10,8,35,0)');
    g.save(); g.translate(0, 790); g.scale(1, .25); g.translate(0, -790);
    fill(shade, () => g.arc(720, 790, 330, 0, Math.PI * 2)); g.restore();
    const ball = g.createRadialGradient(510, 510, 20, 600, 610, 270);
    ball.addColorStop(0, '#ffffff'); ball.addColorStop(.35, '#ff9ec2'); ball.addColorStop(.75, '#4b3a9e'); ball.addColorStop(1, '#171240');
    fill(ball, () => g.arc(600, 600, 205, 0, Math.PI * 2));
    return c;
  }

  function currentPalette() {
    const preset = PALETTES.find((p) => p.id === paletteId);
    const colours = preset ? preset.colours : [$('shadow').value, $('highlight').value];
    return { mode: (preset && preset.mode) || 'tonal', palette: colours.map(D.hexToRgb), hex: colours };
  }

  function documentSize() {
    const choice = $('docSize').value;
    if (choice !== 'image') return choice.split('x').map(Number);
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    const k = Math.min(1, 1600 / Math.max(w, h));
    return [Math.round(w * k), Math.round(h * k)];
  }

  function drawText(g, w, h) {
    textBox = null;
    const lines = $('textValue').value.split('\n');
    if (!$('textOn').checked || !lines.join('').trim()) return;
    const [weight, family] = $('font').value.split('|');
    const setFont = (px) => { g.font = `${weight} ${px}px "${family}", serif`; };
    let size = Math.max(4, ($('textSize').value / 100) * Math.min(w, h * 1.2));
    setFont(size);
    const widest = () => Math.max(...lines.map((l) => g.measureText(l).width));
    // Shrink long or many-line text so it never spills off the canvas.
    const k = Math.min(1, (w * 0.94) / widest(), (h * 0.94) / (size * 1.02 * lines.length));
    if (k < 1) { size *= k; setFont(size); }

    const lead = size * 1.02;
    const x = (w * $('textX').value) / 100;
    const y = (h * $('textY').value) / 100;
    const top = y - (lead * lines.length) / 2;
    const width = widest();
    textBox = { x: x - width / 2, y: top, w: width, h: lead * lines.length };

    const light = radio('tone') === 'light';
    const solid = light ? '#ffffff' : '#000000';
    const rgb = light ? '255,255,255' : '0,0,0';
    const finish = radio('finish');
    const write = (dx = 0, dy = 0) => lines.forEach((l, i) => g.fillText(l, x + dx, top + lead * (i + 0.5) + dy));

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = solid;
    if (finish === 'fade') {
      const fade = g.createLinearGradient(0, top, 0, top + textBox.h);
      fade.addColorStop(0, `rgba(${rgb},1)`);
      fade.addColorStop(1, `rgba(${rgb},.12)`);
      g.fillStyle = fade;
    } else if (finish === 'glow') {
      g.shadowColor = solid;
      g.shadowBlur = size * 0.35;
      write(); write();
      g.shadowBlur = 0;
    } else if (finish === 'shadow') {
      const depth = Math.round(size * 0.22);
      for (let i = depth; i > 0; i--) {
        g.fillStyle = light ? `rgba(0,0,0,${0.22 * (1 - i / depth) + 0.04})` : `rgba(255,255,255,${0.3 * (1 - i / depth) + 0.05})`;
        write(i, i);
      }
      g.fillStyle = solid;
    }
    write();
    g.restore();
  }

  function compose() {
    const [docW, docH] = documentSize();
    const px = Number($('pixelSize').value);
    const w = Math.max(1, Math.round(docW / px)), h = Math.max(1, Math.round(docH / px));
    source.width = w; source.height = h;
    sourceCtx.fillStyle = '#ffffff';
    sourceCtx.fillRect(0, 0, w, h);
    if ($('imageOn').checked) {
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
      const k = Math.max(w / iw, h / ih);   // cover the canvas
      sourceCtx.imageSmoothingQuality = 'high';
      sourceCtx.drawImage(image, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
    }
    drawText(sourceCtx, w, h);
  }

  const options = () => ({
    algorithm,
    ...currentPalette(),
    strength: $('strength').value / 100,
    serpentine: $('serpentine').checked,
  });

  function fitView() {
    const box = $('viewport').getBoundingClientRect();
    const fit = Math.min((box.width - 40) / source.width, (box.height - 40) / source.height);
    if (fit <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const whole = Math.floor(fit * dpr) / dpr;       // each cell = whole screen pixels
    const crisp = whole > 0 && whole / fit > 0.75;
    const scale = crisp ? whole : fit;
    view.style.width = `${source.width * scale}px`;
    view.style.height = `${source.height * scale}px`;
    view.classList.toggle('crisp', crisp || fit * dpr >= 1);
  }

  function paint() {
    view.width = source.width; view.height = source.height;
    if (comparing) viewCtx.drawImage(source, 0, 0);
    else viewCtx.putImageData(result, 0, 0);
    fitView();
  }

  function render() {
    queued = false;
    compose();
    const { width: w, height: h } = source;
    const input = sourceCtx.getImageData(0, 0, w, h).data;
    const adjusted = D.adjust(input, {
      brightness: Number($('brightness').value),
      contrast: Number($('contrast').value),
      invert: $('invert').checked,
    });
    result = new ImageData(D.dither(adjusted, w, h, options()), w, h);
    paint();
    const px = Number($('pixelSize').value);
    $('info').textContent = `Exports at ${w * px} × ${h * px} px`;
  }

  function update() {
    document.querySelectorAll('.slider').forEach((el) => {
      const input = el.querySelector('input');
      const unit = { pixelSize: ' px', strength: '%', textSize: '%', textX: '%', textY: '%' }[input.id] || '';
      el.querySelector('output').textContent = input.value + unit;
    });
    $('textControls').hidden = !$('textOn').checked;
    $('serpentineRow').hidden = !D.KERNELS[algorithm];
    if (!queued) { queued = true; requestAnimationFrame(render); }
  }

  /* Pattern tiles and wordmark are drawn by the same engine, in the current inks. */
  function ramp(canvas, w, h, opts, label) {
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const l = g.createLinearGradient(0, 0, w, 0);
    l.addColorStop(0, '#000'); l.addColorStop(1, '#fff');
    g.fillStyle = l; g.fillRect(0, 0, w, h);
    if (label) {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const fade = g.createLinearGradient(0, 0, w, 0);
      fade.addColorStop(0, '#fff'); fade.addColorStop(1, '#999');
      g.fillStyle = fade; g.font = '700 17px "Pixelify Sans", monospace'; g.textBaseline = 'middle';
      g.fillText(label, 5, h / 2 + 1, w - 10);
    }
    const data = D.dither(g.getImageData(0, 0, w, h).data, w, h, opts);
    g.putImageData(new ImageData(data, w, h), 0, 0);
  }

  function drawSwatches() {
    const opts = options();
    document.querySelectorAll('#algorithms canvas').forEach((c) => ramp(c, 40, 20, { ...opts, algorithm: c.dataset.id, strength: 1 }));
    // Small lettering turns to mush in many colours, so the wordmark falls back to two inks.
    const two = opts.mode === 'color' ? { ...opts, mode: 'tonal', palette: PALETTES[0].colours.map(D.hexToRgb) } : opts;
    ramp($('wordmark'), 116, 20, { ...two, strength: 1 }, 'get dithered');
  }

  function choice(container, name, value, checked, content, onPick) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name, value, checked });
    input.addEventListener('change', onPick);
    label.append(input, content);
    container.append(label);
  }

  D.ALGORITHMS.forEach(({ id, name }) => {
    const span = document.createElement('span');
    const canvas = document.createElement('canvas');
    canvas.dataset.id = id;
    span.append(canvas, name);
    choice($('algorithms'), 'algorithm', id, id === algorithm, span, () => { algorithm = id; drawSwatches(); update(); });
  });

  PALETTES.forEach((p) => {
    const span = document.createElement('span');
    span.className = 'chip';
    const strip = document.createElement('i');
    p.colours.forEach((c) => { const b = document.createElement('b'); b.style.background = c; strip.append(b); });
    span.append(strip, p.name);
    choice($('palettes'), 'palette', p.id, p.id === paletteId, span, () => {
      paletteId = p.id;
      if (!p.mode) { $('shadow').value = p.colours[0]; $('highlight').value = p.colours[p.colours.length - 1]; }
      drawSwatches(); update();
    });
  });

  ['shadow', 'highlight'].forEach((id) => $(id).addEventListener('input', () => {
    paletteId = 'custom';
    document.querySelectorAll('input[name="palette"]').forEach((i) => { i.checked = false; });
    drawSwatches(); update();
  }));

  document.querySelectorAll('.panel input:not([type="file"]):not([type="color"]):not([name="algorithm"]):not([name="palette"]), .panel textarea, .panel select')
    .forEach((el) => el.addEventListener('input', update));
  $('font').addEventListener('change', () => {
    const [weight, family] = $('font').value.split('|');
    document.fonts.load(`${weight} 40px "${family}"`).then(update, update);
  });

  /* Loading images */
  let statusTimer;
  function say(message) {
    $('status').textContent = message;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { $('status').textContent = ''; }, 4000);
  }

  function load(file) {
    if (!file || !file.type.startsWith('image/')) return say('That file isn’t an image. Try a PNG, JPG, GIF or WebP.');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      image = img;
      $('imageOn').checked = true;
      $('docSize').value = 'image';
      update();
    };
    img.onerror = () => { URL.revokeObjectURL(url); say('This browser couldn’t read that image. Try saving it as PNG or JPG.'); };
    img.src = url;
  }

  $('openBtn').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', (e) => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; });
  $('sampleBtn').addEventListener('click', () => { image = makeSample(); $('imageOn').checked = true; update(); });
  window.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dropping'); });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('dropping');
    if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
  });
  window.addEventListener('paste', (e) => {
    const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); load(item.getAsFile()); }
  });

  /* Drag the text on the preview */
  let grab = null;
  const point = (e) => {
    const r = view.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * source.width, y: ((e.clientY - r.top) / r.height) * source.height };
  };
  const onText = (p) => textBox && p.x >= textBox.x && p.x <= textBox.x + textBox.w && p.y >= textBox.y && p.y <= textBox.y + textBox.h;
  view.addEventListener('pointerdown', (e) => {
    const p = point(e);
    if (!onText(p)) return;
    grab = { dx: (source.width * $('textX').value) / 100 - p.x, dy: (source.height * $('textY').value) / 100 - p.y };
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
  });
  view.addEventListener('pointermove', (e) => {
    const p = point(e);
    view.classList.toggle('over-text', Boolean(onText(p)));
    if (!grab) return;
    $('textX').value = Math.round(((p.x + grab.dx) / source.width) * 100);
    $('textY').value = Math.round(((p.y + grab.dy) / source.height) * 100);
    update();
  });
  ['pointerup', 'pointercancel'].forEach((t) => view.addEventListener(t, () => { grab = null; view.classList.remove('dragging'); }));

  /* Compare with the original */
  function compare(on) {
    if (comparing === on || !result) return;
    comparing = on;
    $('compareBtn').setAttribute('aria-pressed', String(on));
    paint();
  }
  const compareBtn = $('compareBtn');
  compareBtn.addEventListener('pointerdown', () => compare(true));
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((t) => compareBtn.addEventListener(t, () => compare(false)));
  compareBtn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); compare(true); } });
  compareBtn.addEventListener('keyup', () => compare(false));
  compareBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  /* Export */
  function exportCanvas() {
    const px = Number($('pixelSize').value);
    const small = document.createElement('canvas');
    small.width = result.width; small.height = result.height;
    small.getContext('2d').putImageData(result, 0, 0);
    const big = document.createElement('canvas');
    big.width = result.width * px; big.height = result.height * px;
    const g = big.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, big.width, big.height);
    return big;
  }
  const pngBlob = () => new Promise((resolve, reject) => exportCanvas().toBlob((b) => (b ? resolve(b) : reject(new Error('no blob'))), 'image/png'));
  function download(blob, name) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('pngBtn').addEventListener('click', async () => {
    try { download(await pngBlob(), 'get-dithered.png'); say('PNG downloaded'); }
    catch { say('Couldn’t make the PNG. Try a larger pixel size.'); }
  });
  $('svgBtn').addEventListener('click', () => {
    if (result.width * result.height > 400000) return say('Too detailed for SVG. Increase the pixel size, then try again.');
    const svg = D.toSvg(result.data, result.width, result.height, Number($('pixelSize').value));
    download(new Blob([svg], { type: 'image/svg+xml' }), 'get-dithered.svg');
    say('SVG downloaded');
  });
  $('copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
      say('Copied');
    } catch { say('This browser blocked copying. Use Download PNG instead.'); }
  });

  $('resetBtn').addEventListener('click', () => {
    document.querySelectorAll('.look input[type="range"], .look input[type="checkbox"]').forEach((i) => {
      if (i.type === 'range') i.value = i.defaultValue; else i.checked = i.defaultChecked;
    });
    document.querySelector('input[name="algorithm"][value="atkinson"]').click();
    document.querySelector('input[name="palette"][value="ink"]').click();
    update();
    say('Settings reset. Your image and text are unchanged.');
  });
  $('aboutBtn').addEventListener('click', () => $('about').showModal());

  new ResizeObserver(() => { if (result) fitView(); }).observe($('viewport'));

  image = makeSample();
  update();
  drawSwatches();
  // Redraw once web fonts are ready, since canvas doesn't wait for them.
  Promise.all(['400 40px "Instrument Serif"', '700 17px "Pixelify Sans"'].map((f) => document.fonts.load(f)))
    .then(() => { drawSwatches(); update(); });
})();
