# Get Dithered

A browser tool for dithering images and text, built as a UI/UX design portfolio project.
No backend, no build step, no dependencies. Images never leave the device.

## Features

- Image and text layers, dithered together
- 11 patterns (error diffusion, ordered, halftone, line, noise, threshold)
- Preset and custom inks
- Text finishes (solid, fade, glow, shadow) with drag to position
- Drop, paste or open images; hold to compare with the original
- Export PNG or SVG, or copy to the clipboard

## Run it

Open `index.html` in a browser.

## Test

    node --test

## Deploy to GitHub Pages

1. Commit and push to `main`.
2. On GitHub: **Settings → Pages → Build and deployment**.
3. Source: **Deploy from a branch**. Branch: `main`, folder: `/ (root)`. Save.
4. The site appears at `https://iffhrzl.github.io/get-dithered/`.

## Design decisions

- **Choose by seeing.** Pattern buttons are live samples drawn in the current inks.
- **Text gets tonal finishes.** Flat black or white type has nothing to dither.
- **Pixels stay square.** The preview snaps to whole screen pixels where it can, to avoid moiré.
- **Controls follow the task.** Content on the left, appearance on the right, export at the top.
  On small screens the preview stays pinned while the controls scroll.

## Layout

    index.html       markup
    css/             styles and inlined fonts
    js/dither.js     dithering engine (pure functions)
    js/app.js        interface
    test/            engine tests

## Credits

Fonts: Instrument Sans, Instrument Serif, Anton, Pixelify Sans and UnifrakturCook,
under the SIL Open Font License 1.1.
