// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isAllowedPermission,
  isAppUrl,
  isSafeExternalUrl,
  isTrustedSender,
  setUpSecurity,
} from './security';

type Handler = (...args: unknown[]) => unknown;

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, (...args: unknown[]) => unknown>,
  openExternal: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('electron', () => {
  const keep =
    (name: string) =>
    (handler: Handler): void => {
      mocks.handlers[name] = handler;
    };
  return {
    app: { on: (name: string, handler: Handler): void => keep(name)(handler) },
    session: {
      defaultSession: {
        setPermissionRequestHandler: keep('request'),
        setPermissionCheckHandler: keep('check'),
      },
    },
    shell: { openExternal: mocks.openExternal },
  };
});
vi.mock('electron-log/main', () => ({ default: { warn: mocks.warn } }));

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

describe('setUpSecurity', () => {
  const contents = {
    getURL: (): string => `${PAGE}#/home`,
    on: (name: string, handler: Handler): void => {
      mocks.handlers[name] = handler;
    },
    setWindowOpenHandler: (handler: Handler): void => {
      mocks.handlers.open = handler;
    },
  };

  beforeEach(() => {
    mocks.openExternal.mockReset().mockResolvedValue(undefined);
    mocks.warn.mockReset();
    setUpSecurity(PAGE);
    mocks.handlers['web-contents-created']({}, contents);
  });

  /** Whether a page may do something that it can be kept from. */
  const isPrevented = (name: string, ...details: unknown[]): boolean => {
    const preventDefault = vi.fn();
    mocks.handlers[name]({ preventDefault }, ...details);
    return preventDefault.mock.calls.length > 0;
  };

  it('keeps every page on the page of the app', () => {
    expect(isPrevented('will-navigate', `${PAGE}#/setup`)).toBe(false);
    expect(mocks.openExternal).not.toHaveBeenCalled();
    expect(isPrevented('will-navigate', 'https://example.org/')).toBe(true);
    expect(mocks.openExternal.mock.calls).toEqual([['https://example.org/']]);
    expect(isPrevented('will-attach-webview')).toBe(true);
  });

  it('opens web pages in the browser, and nothing else', () => {
    const { open } = mocks.handlers;
    expect(open({ url: 'https://example.org/a' })).toEqual({ action: 'deny' });
    expect(mocks.openExternal.mock.calls).toEqual([['https://example.org/a']]);
    for (const url of ['file:///tmp/some-secret', 'some-secret']) {
      expect(open({ url })).toEqual({ action: 'deny' });
    }
    expect(mocks.openExternal).toHaveBeenCalledTimes(1);
    // an address could hold anything
    expect(mocks.warn.mock.calls).toEqual([
      ['[security] did not open a file: link'],
      ['[security] did not open a invalid link'],
    ]);
  });

  it('says so in the log if the browser does not open', async () => {
    mocks.openExternal.mockRejectedValue(new Error('no browser'));
    mocks.handlers.open({ url: 'https://example.org/' });
    await vi.waitFor(() =>
      expect(mocks.warn.mock.calls).toEqual([
        ['[security] could not open a link: Error: no browser'],
      ]),
    );
  });

  it('gives the microphone to its own page, and nothing to others', () => {
    const answerTo = (permission: string, details: unknown): unknown => {
      const callback = vi.fn();
      mocks.handlers.request(contents, permission, callback, details);
      return callback.mock.calls;
    };
    const audio = { mediaTypes: ['audio'] };
    expect(answerTo('media', { ...audio, requestingUrl: PAGE })).toEqual([
      [true],
    ]);
    // without an address, it is the page that asks
    expect(answerTo('media', audio)).toEqual([[true]]);
    expect(mocks.warn).not.toHaveBeenCalled();
    const requestingUrl = 'https://example.org/';
    expect(answerTo('media', { ...audio, requestingUrl })).toEqual([[false]]);
    expect(answerTo('geolocation', {})).toEqual([[false]]);
    expect(mocks.warn.mock.calls).toEqual([
      ['[security] refused the media permission'],
      ['[security] refused the geolocation permission'],
    ]);
  });

  it('says the same if a page asks what it may do', () => {
    const { check } = mocks.handlers;
    const requestingUrl = `${PAGE}#/home`;
    const may = (page: unknown, permission: string, details: object): unknown =>
      check(page, permission, '', details);
    expect(may(contents, 'media', { mediaType: 'audio' })).toBe(true);
    expect(may(null, 'media', { mediaType: 'audio', requestingUrl })).toBe(
      true,
    );
    expect(may(null, 'media', { mediaType: 'audio' })).toBe(false);
    expect(may(contents, 'media', { mediaType: 'video' })).toBe(false);
    expect(may(contents, 'notifications', {})).toBe(false);
    expect(
      may(contents, 'media', { requestingUrl: 'https://example.org/' }),
    ).toBe(false);
  });
});
