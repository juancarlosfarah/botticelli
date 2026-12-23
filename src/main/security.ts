// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent, WebContents, app, session, shell } from 'electron';
import log from 'electron-log/main';

/**
 * Guards between the interface and the rest of the computer. The interface
 * is the app's own page: it may talk to the main process and use the
 * microphone. Every other page, frame or link is kept out of the window.
 */

const decodedPath = (url: URL, ignoreCase: boolean): string => {
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep it encoded
  }
  return ignoreCase ? path.toLowerCase() : path;
};

/**
 * Whether `url` is the app's page, `appUrl`: the same origin as the
 * development server, or the same index.html file. The route after `#`
 * does not matter.
 */
export function isAppUrl(
  url: string,
  appUrl: string,
  // Windows paths ignore case
  ignoreCase = process.platform === 'win32',
): boolean {
  let target: URL;
  let page: URL;
  try {
    target = new URL(url);
    page = new URL(appUrl);
  } catch {
    return false;
  }
  if (page.protocol === 'file:') {
    return (
      target.protocol === 'file:' &&
      target.host === page.host &&
      decodedPath(target, ignoreCase) === decodedPath(page, ignoreCase)
    );
  }
  return target.origin === page.origin;
}

/** Links open in the browser only if they are web pages (https). */
export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * The only permission the app grants: the microphone, to its own page.
 * `mediaTypes` lists what a request for `media` asks for.
 */
export function isAllowedPermission(
  permission: string,
  mediaTypes: readonly string[] | undefined,
  requestingUrl: string,
  appUrl: string,
): boolean {
  return (
    permission === 'media' &&
    isAppUrl(requestingUrl, appUrl) &&
    mediaTypes !== undefined &&
    mediaTypes.length > 0 &&
    mediaTypes.every((type) => type === 'audio')
  );
}

/** Whether an IPC message comes from the app's page. */
export function isTrustedSender(event: IpcMainEvent, appUrl: string): boolean {
  // null when read after the page has changed (Electron 33 and later)
  const frame = event.senderFrame;
  return frame ? isAppUrl(frame.url, appUrl) : false;
}

const protocolOf = (url: string): string => {
  try {
    return new URL(url).protocol;
  } catch {
    return 'invalid';
  }
};

function openInBrowser(url: string): void {
  if (isSafeExternalUrl(url)) {
    shell.openExternal(url).catch((error) => {
      log.warn(`[security] could not open a link: ${error}`);
    });
  } else {
    // the address could hold anything: log its kind only
    log.warn(`[security] did not open a ${protocolOf(url)} link`);
  }
}

/**
 * Keeps every window on the app's page: links to web pages open in the
 * browser, everything else is refused, and no window, frame or webview is
 * created.
 */
export function guardWebContents(contents: WebContents, appUrl: string): void {
  contents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, appUrl)) {
      event.preventDefault();
      openInBrowser(url);
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: 'deny' };
  });
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
}

/**
 * Sets up the guards. Call once, before the first window is created.
 */
export function setUpSecurity(appUrl: string): void {
  app.on('web-contents-created', (_event, contents) => {
    guardWebContents(contents, appUrl);
  });

  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    const allowed = isAllowedPermission(
      permission,
      'mediaTypes' in details ? details.mediaTypes : undefined,
      details.requestingUrl || contents.getURL(),
      appUrl,
    );
    if (!allowed) {
      log.warn(`[security] refused the ${permission} permission`);
    }
    callback(allowed);
  });
  ses.setPermissionCheckHandler((contents, permission, _origin, details) => {
    const requestingUrl = details.requestingUrl || contents?.getURL() || '';
    return (
      permission === 'media' &&
      details.mediaType !== 'video' &&
      isAppUrl(requestingUrl, appUrl)
    );
  });
}
