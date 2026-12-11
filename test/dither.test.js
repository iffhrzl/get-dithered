const test = require('node:test');
const assert = require('node:assert');
const D = require('../js/dither.js');

const flat = (w, h, v) => {
  const a = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = v;
  return a;
};
const BW = [[0, 0, 0], [255, 255, 255]];
const lightShare = (a) => a.filter((v, i) => i % 4 === 0 && v === 255).length / (a.length / 4);

for (const { id } of D.ALGORITHMS) {
  test(`${id}: only palette colours, black stays black, white stays white`, () => {
    const mid = D.dither(flat(48, 48, 128), 48, 48, { algorithm: id, palette: BW });
    for (let i = 0; i < mid.length; i += 4) assert.ok(mid[i] === 0 || mid[i] === 255);
    assert.strictEqual(lightShare(D.dither(flat(48, 48, 0), 48, 48, { algorithm: id, palette: BW })), 0);
    assert.strictEqual(lightShare(D.dither(flat(48, 48, 255), 48, 48, { algorithm: id, palette: BW })), 1);
    if (id !== 'threshold') {
      const share = lightShare(D.dither(flat(48, 48, 64), 48, 48, { algorithm: id, palette: BW }));
      assert.ok(Math.abs(share - 0.25) < 0.08, `25% grey gave ${share}`);
    }
  });
}

test('colour mode keeps an exact palette colour', () => {
  const red = new Uint8ClampedArray([255, 0, 0, 255]);
  const out = D.dither(red, 1, 1, { mode: 'color', palette: [[0, 0, 0], [255, 0, 0]] });
  assert.deepStrictEqual([...out], [255, 0, 0, 255]);
});

test('adjust flattens transparency onto white', () => {
  assert.deepStrictEqual([...D.adjust(new Uint8ClampedArray([0, 0, 0, 0]))], [255, 255, 255, 255]);
});

test('svg merges runs of one colour', () => {
  assert.match(D.toSvg(flat(4, 1, 0), 4, 1, 2), /width="8".*M0 0h4v1h-4z/);
});
