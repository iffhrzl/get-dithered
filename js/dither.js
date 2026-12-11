/* Pure dithering engine. No DOM access, so it runs in the browser and in Node tests. */
(function (root) {
  'use strict';

  // Error-diffusion kernels: [dx, dy, weight], plus the divisor.
  const KERNELS = {
    floyd:    { d: 16, k: [[1,0,7],[-1,1,3],[0,1,5],[1,1,1]] },
    atkinson: { d: 8,  k: [[1,0,1],[2,0,1],[-1,1,1],[0,1,1],[1,1,1],[0,2,1]] },
    jarvis:   { d: 48, k: [[1,0,7],[2,0,5],[-2,1,3],[-1,1,5],[0,1,7],[1,1,5],[2,1,3],[-2,2,1],[-1,2,3],[0,2,5],[1,2,3],[2,2,1]] },
    stucki:   { d: 42, k: [[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2],[-2,2,1],[-1,2,2],[0,2,4],[1,2,2],[2,2,1]] },
    sierra:   { d: 4,  k: [[1,0,2],[-1,1,1],[0,1,1]] },
  };

  function bayer(n) {
    let m = [[0]];
    while (m.length < n) {
      const s = m.length;
      const next = Array.from({ length: s * 2 }, () => new Array(s * 2));
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + s] = v + 2;
        next[y + s][x] = v + 3;
        next[y + s][x + s] = v + 1;
      }
      m = next;
    }
    return m;
  }

  // Turn a "which cell fills first" score into an evenly spaced threshold matrix.
  function ranked(n, score) {
    const cells = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cells.push({ x, y, s: score(x, y) });
    cells.sort((a, b) => a.s - b.s || a.y - b.y || a.x - b.x);
    const m = Array.from({ length: n }, () => new Array(n));
    cells.forEach((c, i) => { m[c.y][c.x] = i; });
    return m;
  }

  const MATRICES = {
    bayer4: bayer(4),
    bayer8: bayer(8),
    halftone: ranked(8, (x, y) => -(Math.cos(Math.PI * (x + y) / 4) + Math.cos(Math.PI * (x - y) / 4))),
    lines: ranked(6, (x, y) => Math.abs(y - 2.5) + x * 0.001),
  };

  const ALGORITHMS = [
    { id: 'floyd', name: 'Floyd–Steinberg' },
    { id: 'atkinson', name: 'Atkinson' },
    { id: 'jarvis', name: 'Jarvis' },
    { id: 'stucki', name: 'Stucki' },
    { id: 'sierra', name: 'Sierra Lite' },
    { id: 'bayer4', name: 'Bayer 4×4' },
    { id: 'bayer8', name: 'Bayer 8×8' },
    { id: 'halftone', name: 'Halftone dot' },
    { id: 'lines', name: 'Line screen' },
    { id: 'noise', name: 'Noise' },
    { id: 'threshold', name: 'Threshold' },
  ];

  function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Brightness and contrast are -100..100. Transparent pixels are flattened onto white.
  function adjust(data, { brightness = 0, contrast = 0, invert = false } = {}) {
    const c = contrast * 2.55;
    const f = (259 * (c + 255)) / (255 * (259 - c));
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const v = f * (i - 128) + 128 + brightness * 1.28;
      lut[i] = invert ? 255 - Math.max(0, Math.min(255, v)) : v;
    }
    const out = new Uint8ClampedArray(data.length);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      for (let j = 0; j < 3; j++) out[i + j] = lut[Math.round(data[i + j] * a + 255 * (1 - a))];
      out[i + 3] = 255;
    }
    return out;
  }

  /*
   * mode 'tonal': palette is ordered shadows -> highlights and pixels are matched by luminance.
   * mode 'color': pixels are matched to the closest palette colour.
   */
  function dither(data, width, height, opts) {
    const { algorithm = 'floyd', palette, mode = 'tonal', strength = 1, serpentine = true } = opts;
    const tonal = mode === 'tonal';
    const ch = tonal ? 1 : 3;
    const buf = new Float32Array(width * height * ch);

    for (let p = 0; p < width * height; p++) {
      const i = p * 4;
      if (tonal) buf[p] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      else for (let c = 0; c < 3; c++) buf[p * 3 + c] = data[i + c];
    }

    const levels = palette.length - 1;
    const step = 255 / levels;
    const nearest = (p) => {
      if (tonal) return Math.max(0, Math.min(levels, Math.round(buf[p] / step)));
      let best = 0, dist = Infinity;
      const r = buf[p * 3], g = buf[p * 3 + 1], b = buf[p * 3 + 2];
      for (let i = 0; i < palette.length; i++) {
        const q = palette[i];
        const d = 2 * (r - q[0]) ** 2 + 4 * (g - q[1]) ** 2 + 3 * (b - q[2]) ** 2;
        if (d < dist) { dist = d; best = i; }
      }
      return best;
    };

    const out = new Uint8ClampedArray(width * height * 4);
    const kernel = KERNELS[algorithm];
    const matrix = MATRICES[algorithm];
    const spread = (tonal ? step : 128) * strength;
    let seed = 2463534242;
    const random = () => {            // seeded, so the noise stays still while you edit
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };

    for (let y = 0; y < height; y++) {
      const reverse = Boolean(kernel) && serpentine && y % 2 === 1;
      for (let n = 0; n < width; n++) {
        const x = reverse ? width - 1 - n : n;
        const p = y * width + x;

        if (matrix) {
          const size = matrix.length;
          const t = (matrix[y % size][x % size] + 0.5) / (size * size) - 0.5;
          for (let c = 0; c < ch; c++) buf[p * ch + c] += t * spread;
        } else if (algorithm === 'noise') {
          const t = random() - 0.5;
          for (let c = 0; c < ch; c++) buf[p * ch + c] += t * spread;
        }

        const index = nearest(p);
        const colour = palette[index];
        out[p * 4] = colour[0]; out[p * 4 + 1] = colour[1]; out[p * 4 + 2] = colour[2]; out[p * 4 + 3] = 255;

        if (!kernel) continue;
        for (let c = 0; c < ch; c++) {
          const target = tonal ? index * step : colour[c];
          const value = Math.max(0, Math.min(255, buf[p * ch + c]));
          const error = (value - target) * strength;
          for (const [dx, dy, w] of kernel.k) {
            const nx = x + (reverse ? -dx : dx), ny = y + dy;
            if (nx >= 0 && nx < width && ny < height) buf[(ny * width + nx) * ch + c] += (error * w) / kernel.d;
          }
        }
      }
    }
    return out;
  }

  // One <path> per colour, made of horizontal runs, to keep SVG files small.
  function toSvg(data, width, height, scale) {
    const paths = new Map();
    for (let y = 0; y < height; y++) {
      let x = 0;
      while (x < width) {
        const i = (y * width + x) * 4;
        let end = x + 1;
        while (end < width) {
          const j = (y * width + end) * 4;
          if (data[j] !== data[i] || data[j + 1] !== data[i + 1] || data[j + 2] !== data[i + 2]) break;
          end++;
        }
        const hex = '#' + [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
        if (!paths.has(hex)) paths.set(hex, []);
        paths.get(hex).push(`M${x} ${y}h${end - x}v1h${x - end}z`);
        x = end;
      }
    }
    const body = [...paths].map(([fill, d]) => `<path fill="${fill}" d="${d.join('')}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${body}</svg>`;
  }

  const api = { ALGORITHMS, MATRICES, KERNELS, hexToRgb, adjust, dither, toSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Dither = api;
})(typeof window !== 'undefined' ? window : globalThis);
