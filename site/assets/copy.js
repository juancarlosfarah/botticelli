// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/* Copy buttons for the commands, the APA reference and the BibTeX entry ([data-copy] elements). */
(() => {
  'use strict';

  const announcer = document.createElement('p');
  announcer.className = 'visually-hidden';
  announcer.setAttribute('aria-live', 'polite');
  document.body.append(announcer);

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to a temporary text area below.
      }
    }
    const previous = document.activeElement;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'visually-hidden';
    document.body.append(area);
    area.focus({ preventScroll: true });
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    area.remove();
    if (previous instanceof HTMLElement)
      previous.focus({ preventScroll: true });
    return copied;
  }

  for (const source of document.querySelectorAll('[data-copy]')) {
    const container = source.closest('.code-block');
    if (!container) continue;

    const what = source.dataset.copy;
    const label = document.createElement('span');
    label.textContent = 'Copy';
    const detail = document.createElement('span');
    detail.className = 'visually-hidden';
    detail.textContent = ` ${what}`;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.append(label, detail);

    let timer;
    button.addEventListener('click', async () => {
      const copied = await copyText(source.textContent.trim());
      label.textContent = copied ? 'Copied' : 'Failed';
      announcer.textContent = copied
        ? `Copied the ${what} to the clipboard.`
        : 'Copying failed. Select the text and copy it yourself.';
      clearTimeout(timer);
      timer = setTimeout(() => {
        label.textContent = 'Copy';
        announcer.textContent = '';
      }, 2000);
    });

    container.classList.add('has-copy');
    container.append(button);
  }
})();
