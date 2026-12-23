// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Draws the app's icons from build/icon.svg, with Electron's Chromium:
 *
 *   npx electron scripts/render-icons.cjs
 */
const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const svg = readFileSync(path.join(root, 'build', 'icon.svg'), 'utf8');

// each icon, and its width and height in pixels
const ICONS = [
  // electron-builder makes the installers' icons from it
  ['build/icon.png', 1024],
  // the window's icon on Linux
  ['resources/icon.png', 512],
  ['site/assets/icon.png', 192],
];

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  for (const [file, size] of ICONS) {
    const window = new BrowserWindow({
      width: size,
      height: size,
      show: false,
      frame: false,
      transparent: true,
      webPreferences: { offscreen: true },
    });
    const sized = svg.replace(
      'width="1024" height="1024"',
      `width="${size}" height="${size}"`,
    );
    const page = `<body style="margin:0;overflow:hidden">${sized}</body>`;
    await window.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(page)}`,
    );
    // the first frame can come before the drawing
    await new Promise((resolve) => setTimeout(resolve, 500));
    let image = await window.webContents.capturePage({
      x: 0,
      y: 0,
      width: size,
      height: size,
    });
    if (image.getSize().width !== size) {
      image = image.resize({ width: size, height: size, quality: 'best' });
    }
    writeFileSync(path.join(root, file), image.toPNG());
    console.log(`${file}: ${size} × ${size}`);
  }
  app.quit();
});
