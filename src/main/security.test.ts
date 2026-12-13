// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent } from 'electron';
import { describe, expect, it, vi } from 'vitest';

import {
  isAllowedPermission,
  isAppUrl,
  isSafeExternalUrl,
  isTrustedSender,
} from './security';

vi.mock('electron', () => ({ app: {}, session: {}, shell: {} }));
vi.mock('electron-log/main', () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const PAGE =
  'file:///Applications/botticelli.app/Contents/Resources/app/out/renderer/index.html';
const DEV = 'http://localhost:5173';

describe('isAppUrl', () => {
  it('accepts the app page, whatever the route', () => {
    expect(isAppUrl(PAGE, PAGE, false)).toBe(true);
    expect(isAppUrl(`${PAGE}#/setup`, PAGE, false)).toBe(true);
    expect(isAppUrl(`${PAGE}?x=1#/experiments/2`, PAGE, false)).toBe(true);
  });

  it('refuses other files', () => {
    expect(
      isAppUrl('file:///Users/someone/Downloads/page.html', PAGE, false),
    ).toBe(false);
    expect(
      isAppUrl(PAGE.replace('index.html', 'other.html'), PAGE, false),
    ).toBe(false);
    expect(
      isAppUrl(PAGE.replace('file:///', 'file://server/'), PAGE, false),
    ).toBe(false);
  });

  it('compares paths decoded, and without case on Windows', () => {
    const windows =
      'file:///C:/Users/Jos%C3%A9/AppData/Local/Programs/botticelli/resources/app/out/renderer/index.html';
    expect(isAppUrl(windows.replace('C:', 'c:'), windows, true)).toBe(true);
    expect(isAppUrl(windows.replace('Jos%C3%A9', 'José'), windows, true)).toBe(
      true,
    );
    expect(isAppUrl(windows.replace('C:', 'c:'), windows, false)).toBe(false);
    expect(
      isAppUrl(windows.replace('index.html', 'Index.html'), windows, true),
    ).toBe(true);
  });

  it('accepts the development server only', () => {
    expect(isAppUrl(`${DEV}/#/setup`, DEV)).toBe(true);
    expect(isAppUrl(`${DEV}/src/main.tsx`, DEV)).toBe(true);
    expect(isAppUrl('http://localhost:5174/', DEV)).toBe(false);
    expect(isAppUrl('https://localhost:5173/', DEV)).toBe(false);
    expect(isAppUrl('https://example.org/', DEV)).toBe(false);
    expect(isAppUrl(PAGE, DEV)).toBe(false);
  });

  it('refuses what is not a URL', () => {
    expect(isAppUrl('', PAGE)).toBe(false);
    expect(isAppUrl('index.html', PAGE)).toBe(false);
    expect(isAppUrl(PAGE, '')).toBe(false);
  });
});

describe('isSafeExternalUrl', () => {
  it('opens web pages only', () => {
    expect(
      isSafeExternalUrl(
        'https://github.com/juancarlosfarah/botticelli/releases',
      ),
    ).toBe(true);
    for (const url of [
      'http://example.org/',
      'file:///etc/passwd',
      'smb://server/share',
      'javascript:alert(1)',
      'ms-msdt:/id',
      'not a url',
    ]) {
      expect(isSafeExternalUrl(url)).toBe(false);
    }
  });
});

describe('isAllowedPermission', () => {
  it('lets the app page use the microphone', () => {
    expect(
      isAllowedPermission('media', ['audio'], `${PAGE}#/interactions/1`, PAGE),
    ).toBe(true);
  });

  it('refuses the camera, and requests without media types', () => {
    expect(isAllowedPermission('media', ['audio', 'video'], PAGE, PAGE)).toBe(
      false,
    );
    expect(isAllowedPermission('media', ['video'], PAGE, PAGE)).toBe(false);
    expect(isAllowedPermission('media', [], PAGE, PAGE)).toBe(false);
    expect(isAllowedPermission('media', undefined, PAGE, PAGE)).toBe(false);
  });

  it('refuses other pages and other permissions', () => {
    expect(
      isAllowedPermission('media', ['audio'], 'https://example.org/', PAGE),
    ).toBe(false);
    for (const permission of [
      'notifications',
      'geolocation',
      'clipboard-read',
      'openExternal',
      'fullscreen',
    ]) {
      expect(isAllowedPermission(permission, ['audio'], PAGE, PAGE)).toBe(
        false,
      );
    }
  });
});

describe('isTrustedSender', () => {
  const event = (url: string | undefined): IpcMainEvent =>
    ({
      senderFrame: url === undefined ? null : { url },
    }) as unknown as IpcMainEvent;

  it('trusts the app page only', () => {
    expect(isTrustedSender(event(`${PAGE}#/setup`), PAGE)).toBe(true);
    expect(isTrustedSender(event('https://example.org/'), PAGE)).toBe(false);
    expect(isTrustedSender(event('file:///tmp/page.html'), PAGE)).toBe(false);
    expect(isTrustedSender(event(undefined), PAGE)).toBe(false);
  });
});
