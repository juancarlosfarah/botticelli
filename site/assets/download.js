// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/*
 * Download links for Botticelli.
 *
 * Detects the visitor's operating system (and, when the browser reports it, the CPU
 * architecture), asks the GitHub API for the latest release, and points the download
 * buttons at the matching installers. Without JavaScript, or when GitHub cannot be
 * reached, every button keeps linking to the Releases page.
 */
(() => {
  'use strict';

  if (!window.fetch || !window.AbortController) return;

  const REPO = 'juancarlosfarah/botticelli';
  const RELEASES_URL = `https://github.com/${REPO}/releases`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
  const TIMEOUT_MS = 10000;

  // Installer names come from the release workflow, e.g. botticelli-1.0.0-mac-arm64.dmg.
  const TARGETS = {
    'mac-arm64': {
      pattern: /-mac-arm64\.dmg$/,
      label: 'Download for macOS (Apple silicon)',
      shortLabel: 'Download for Apple silicon',
    },
    'mac-x64': {
      pattern: /-mac-x64\.dmg$/,
      label: 'Download for macOS (Intel)',
      shortLabel: 'Download for Intel Mac',
    },
    'win-x64': {
      pattern: /-win-x64-setup\.exe$/,
      label: 'Download for Windows',
    },
    'linux-appimage': {
      pattern: /\.AppImage$/,
      label: 'Download for Linux (AppImage)',
      shortLabel: 'Download AppImage',
    },
    'linux-deb': {
      pattern: /-amd64\.deb$/,
      label: 'Download for Linux (.deb)',
      shortLabel: 'Download .deb',
    },
  };
  const CHECKSUMS = 'SHA256SUMS.txt';

  // Values of navigator.userAgentData.platform, lower-cased.
  const PLATFORMS = {
    macos: 'mac',
    windows: 'windows',
    linux: 'linux',
    android: 'mobile',
    ios: 'mobile',
  };

  function detectFromUserAgent() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    if (/Android|iPhone|iPad|iPod/i.test(ua)) return { os: 'mobile' };
    if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) {
      // iPadOS presents itself as a Mac; touch support gives it away.
      if (navigator.maxTouchPoints > 1) return { os: 'mobile' };
      // Safari and Firefox say "Intel" on every Mac, so the architecture is unknown.
      return { os: 'mac', arch: 'unknown' };
    }
    if (/Win/i.test(platform) || /Windows/i.test(ua)) return { os: 'windows' };
    if (/CrOS/.test(ua)) return { os: 'other' };
    const linux = `${platform} ${ua}`;
    if (/Linux|X11/i.test(linux))
      return { os: 'linux', arch: /aarch64|arm/i.test(linux) ? 'arm' : 'x86' };
    return { os: 'other' };
  }

  async function detectSystem() {
    const uaData = navigator.userAgentData;
    if (!uaData || !uaData.platform) return detectFromUserAgent();
    const os = PLATFORMS[uaData.platform.toLowerCase()] || 'other';
    if (
      (os !== 'mac' && os !== 'linux') ||
      typeof uaData.getHighEntropyValues !== 'function'
    ) {
      return { os, arch: 'unknown' };
    }
    try {
      // Chromium browsers report "arm" on Apple silicon and "x86" on Intel.
      const { architecture } = await uaData.getHighEntropyValues([
        'architecture',
      ]);
      return {
        os,
        arch:
          architecture === 'arm' || architecture === 'x86'
            ? architecture
            : 'unknown',
      };
    } catch {
      return { os, arch: 'unknown' };
    }
  }

  // Installers to offer first for the detected system.
  function recommendedTargets(system) {
    if (system.os === 'mac') {
      if (system.arch === 'arm') return ['mac-arm64'];
      if (system.arch === 'x86') return ['mac-x64'];
      return ['mac-arm64', 'mac-x64'];
    }
    if (system.os === 'windows') return ['win-x64'];
    if (system.os === 'linux' && system.arch !== 'arm')
      return ['linux-appimage', 'linux-deb'];
    return [];
  }

  // Only ever link to files on github.com.
  function githubUrl(value) {
    return typeof value === 'string' && value.startsWith('https://github.com/')
      ? value
      : null;
  }

  function findAssets(release) {
    const assets = (Array.isArray(release.assets) ? release.assets : []).filter(
      (asset) =>
        asset &&
        typeof asset.name === 'string' &&
        githubUrl(asset.browser_download_url),
    );
    const installers = {};
    for (const [id, target] of Object.entries(TARGETS)) {
      installers[id] =
        assets.find((asset) => target.pattern.test(asset.name)) || null;
    }
    return {
      installers,
      checksums: assets.find((asset) => asset.name === CHECKSUMS) || null,
      releaseUrl: githubUrl(release.html_url) || RELEASES_URL,
    };
  }

  async function fetchLatestRelease() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(API_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
      });
      if (response.status === 404) return { state: 'none' };
      if (!response.ok) return { state: 'error' };
      const release = await response.json();
      return { state: 'ok', release, ...findAssets(release) };
    } catch {
      return { state: 'error' };
    } finally {
      clearTimeout(timer);
    }
  }

  function h(tag, attributes, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes || {}))
      node.setAttribute(name, value);
    node.append(...children);
    return node;
  }

  function link(href, text) {
    return h('a', { href }, text);
  }

  function formatSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    return bytes >= 1e6
      ? `${Math.round(bytes / 1e6)} MB`
      : `${Math.max(1, Math.round(bytes / 1e3))} kB`;
  }

  function versionOf(release) {
    return String(release.tag_name || release.name || 'latest');
  }

  function hasInstallers(result) {
    return (
      result.state === 'ok' && Object.values(result.installers).some(Boolean)
    );
  }

  function renderStatus(result) {
    const box = document.getElementById('release-status');
    if (!box) return;
    box.hidden = false;
    box.classList.toggle(
      'notice-warning',
      result.state === 'none' || result.state === 'error',
    );

    if (result.state === 'checking') {
      box.replaceChildren(
        h('p', {}, 'Checking GitHub for the latest release…'),
      );
    } else if (result.state === 'none') {
      box.replaceChildren(
        h('p', {}, h('strong', {}, 'No release published yet.')),
        h(
          'p',
          {},
          'Installers will be listed here once the first release is out. Until then, check the ',
          link(RELEASES_URL, 'Releases page on GitHub'),
          ' or ',
          link('#build-from-source', 'build Botticelli from source'),
          '.',
        ),
      );
    } else if (result.state === 'error') {
      box.replaceChildren(
        h('p', {}, h('strong', {}, 'Could not check for the latest release.')),
        h(
          'p',
          {},
          'GitHub did not answer, or its limit on anonymous requests was reached. Find the installers on the ',
          link(RELEASES_URL, 'Releases page'),
          ', or ',
          link('#build-from-source', 'build Botticelli from source'),
          '.',
        ),
      );
    } else {
      const { release } = result;
      const line = h(
        'p',
        {},
        'Latest release: ',
        h('strong', {}, versionOf(release)),
      );
      const published = new Date(release.published_at);
      if (!Number.isNaN(published.getTime())) {
        const date = published.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        line.append(
          ', published ',
          h('time', { datetime: release.published_at }, date),
        );
      }
      line.append('. ', link(result.releaseUrl, 'Release notes'));
      box.replaceChildren(line);
      if (!hasInstallers(result)) {
        box.classList.add('notice-warning');
        box.append(
          h(
            'p',
            {},
            'This release has no installers attached. See ',
            link(RELEASES_URL, 'all releases'),
            ' or ',
            link('#build-from-source', 'build from source'),
            '.',
          ),
        );
      }
    }
  }

  function renderInstallers(result, system) {
    const recommended = recommendedTargets(system);
    for (const anchor of document.querySelectorAll('a[data-target]')) {
      if (result.state !== 'ok') continue;
      const id = anchor.dataset.target;
      const asset = result.installers[id];
      let meta = anchor.querySelector('.installer-meta');
      if (!meta) {
        meta = h('span', { class: 'installer-meta' });
        anchor.append(' ', meta); // the space keeps the size apart in the link's accessible name
      }
      anchor.classList.toggle('is-missing', !asset);
      anchor.classList.toggle(
        'is-recommended',
        Boolean(asset) && recommended.length === 1 && recommended[0] === id,
      );
      anchor.href = asset ? asset.browser_download_url : result.releaseUrl;
      meta.textContent = asset ? formatSize(asset.size) : 'not in this release';
    }

    for (const card of document.querySelectorAll('.platform[data-os]')) {
      const detected = card.dataset.os === system.os;
      const heading = card.querySelector('h3');
      card.classList.toggle('is-detected', detected);
      if (detected && heading && !heading.querySelector('.badge')) {
        heading.append(' ', h('span', { class: 'badge' }, 'Your system'));
      }
    }

    const hint = document.getElementById('mac-hint');
    if (hint)
      hint.classList.toggle(
        'is-emphasized',
        system.os === 'mac' && system.arch === 'unknown',
      );
  }

  function renderChecksums(result) {
    const code = document.querySelector('#checksums code');
    if (!code || result.state !== 'ok' || !result.checksums) return;
    code.replaceWith(
      h(
        'a',
        { href: result.checksums.browser_download_url },
        h('code', {}, CHECKSUMS),
      ),
    );
  }

  function unavailableNote(system) {
    if (system.os === 'mobile')
      return 'Botticelli is a desktop app for macOS, Windows and Linux. ';
    if (system.os === 'linux' && system.arch === 'arm') {
      return 'The Linux installers are for x86-64 only; on ARM, build from source. ';
    }
    if (system.os === 'other') return '';
    return 'This release has no installer for your system. ';
  }

  function renderHero(result, system) {
    const primary = document.getElementById('hero-download');
    const note = document.getElementById('hero-note');
    if (!primary || !note) return;

    if (result.state === 'none') {
      primary.href = '#download';
      note.replaceChildren(
        'No release published yet. ',
        link('#build-from-source', 'Build from source'),
        ' or check ',
        link(RELEASES_URL, 'GitHub Releases'),
        ' later.',
      );
      return;
    }
    if (result.state === 'error') {
      note.replaceChildren(
        'Could not check for the latest release. Find the installers on ',
        link(RELEASES_URL, 'GitHub Releases'),
        '.',
      );
      return;
    }

    const version = versionOf(result.release);
    const targets = recommendedTargets(system).filter(
      (id) => result.installers[id],
    );
    if (targets.length === 0) {
      primary.href = '#download';
      note.replaceChildren(
        `${unavailableNote(system)}Latest release: ${version}. `,
        link('#download', 'All downloads'),
      );
      return;
    }

    const [first, ...others] = targets.map((id) => {
      const target = TARGETS[id];
      return {
        href: result.installers[id].browser_download_url,
        label:
          targets.length > 1 && target.shortLabel
            ? target.shortLabel
            : target.label,
      };
    });
    // Change the existing button rather than replacing it, so that a
    // keyboard user who focused it while the request was pending keeps focus.
    primary.href = first.href;
    primary.textContent = first.label;
    primary.after(
      ...others.map(({ href, label }) =>
        h('a', { class: 'button button-primary', href }, label),
      ),
    );
    const details = [version];
    if (targets.length === 1)
      details.push(formatSize(result.installers[targets[0]].size));
    note.replaceChildren(
      `${details.filter(Boolean).join(' · ')} · `,
      link('#download', 'All downloads'),
    );
    if (system.os === 'mac' && system.arch === 'unknown') {
      note.before(
        h(
          'p',
          { class: 'hero-hint' },
          'Not sure which Mac you have? Apple menu → About This Mac → Chip.',
        ),
      );
    }
  }

  async function main() {
    renderStatus({ state: 'checking' });
    const [system, result] = await Promise.all([
      detectSystem(),
      fetchLatestRelease(),
    ]);
    renderStatus(result);
    renderInstallers(result, system);
    renderChecksums(result);
    renderHero(result, system);
  }

  main().catch(() => {
    // Leave the static links to the Releases page in place.
    try {
      renderStatus({ state: 'error' });
    } catch {
      // Nothing else to do.
    }
  });
})();
