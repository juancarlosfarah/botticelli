// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { is } from '@electron-toolkit/utils';
import { Menu } from 'electron';
import type { i18n } from 'i18next';

import { LANGUAGE_CHANGED_CHANNEL } from '../shared/channels';
import whitelist from '../shared/locales/whitelist';
import { HOME_PAGE } from './identity';

const isMac = process.platform === 'darwin';

const MenuBuilder = function (
  mainWindow,
  appName,
): { buildMenu: (i18nextMainBackend: i18n) => Menu } {
  // https://electronjs.org/docs/api/menu#main-process
  // annotating the template's type exposes old role names: a job for a
  // clean-up of the menu
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const defaultTemplate = function (i18nextMainBackend: i18n) {
    return [
      // { role: "appMenu" }
      ...(isMac
        ? [
            {
              label: appName,
              submenu: [
                {
                  role: 'about',
                  label: i18nextMainBackend.t('About'),
                },
                {
                  type: 'separator',
                },

                {
                  type: 'separator',
                },
                {
                  role: 'hide',
                  label: i18nextMainBackend.t('Hide'),
                },
                {
                  role: 'hideothers',
                  label: i18nextMainBackend.t('Hide Others'),
                },
                {
                  role: 'unhide',
                  label: i18nextMainBackend.t('Unhide'),
                },
                {
                  type: 'separator',
                },
                {
                  role: 'quit',
                  label: i18nextMainBackend.t('Quit'),
                },
                {
                  type: 'separator',
                },
              ],
            },
          ]
        : []),
      // { role: "fileMenu" }
      {
        label: i18nextMainBackend.t('File'),
        submenu: [
          // on a Mac, the app quits from its own menu
          isMac
            ? {
                role: 'close',
                label: i18nextMainBackend.t('Close'),
              }
            : {
                role: 'quit',
                label: i18nextMainBackend.t('Exit'),
              },
        ],
      },
      // { role: "editMenu" }
      {
        label: i18nextMainBackend.t('Edit'),
        submenu: [
          {
            role: 'undo',
            label: i18nextMainBackend.t('Undo'),
          },
          {
            role: 'redo',
            label: i18nextMainBackend.t('Redo'),
          },
          {
            type: 'separator',
          },
          {
            role: 'cut',
            label: i18nextMainBackend.t('Cut'),
          },
          {
            role: 'copy',
            label: i18nextMainBackend.t('Copy'),
          },
          {
            role: 'paste',
            label: i18nextMainBackend.t('Paste'),
          },
          ...(isMac
            ? [
                {
                  role: 'pasteAndMatchStyle',
                  label: i18nextMainBackend.t('Paste and Match Style'),
                },
                {
                  role: 'delete',
                  label: i18nextMainBackend.t('Delete'),
                },
                {
                  role: 'selectAll',
                  label: i18nextMainBackend.t('Select All'),
                },
                {
                  type: 'separator',
                },
                {
                  label: i18nextMainBackend.t('Speech'),
                  submenu: [
                    {
                      role: 'startspeaking',
                      label: i18nextMainBackend.t('Start Speaking'),
                    },
                    {
                      role: 'stopspeaking',
                      label: i18nextMainBackend.t('Stop Speaking'),
                    },
                  ],
                },
              ]
            : [
                {
                  role: 'delete',
                  label: i18nextMainBackend.t('Delete'),
                },
                {
                  type: 'separator',
                },
                {
                  role: 'selectAll',
                  label: i18nextMainBackend.t('Select All'),
                },
              ]),
        ],
      },
      // { role: "viewMenu" }
      {
        label: i18nextMainBackend.t('View'),
        submenu: [
          // Without their shortcuts in installed copies: the page starts again
          // at the login page, which nobody should reach by accident in the
          // middle of an interview. The developer tools are turned off there
          // (createWindow in index.ts).
          ...(is.dev
            ? [
                {
                  role: 'reload',
                  label: i18nextMainBackend.t('Reload'),
                },
                {
                  role: 'forcereload',
                  label: i18nextMainBackend.t('Force Reload'),
                },
                {
                  role: 'toggledevtools',
                  label: i18nextMainBackend.t('Toggle Developer Tools'),
                },
              ]
            : [
                {
                  label: i18nextMainBackend.t('Reload'),
                  click: (): void => mainWindow.webContents.reload(),
                },
                {
                  label: i18nextMainBackend.t('Force Reload'),
                  click: (): void =>
                    mainWindow.webContents.reloadIgnoringCache(),
                },
              ]),
          {
            type: 'separator',
          },
          {
            role: 'resetzoom',
            label: i18nextMainBackend.t('Reset Zoom'),
          },
          {
            role: 'zoomin',
            label: i18nextMainBackend.t('Zoom In'),
          },
          {
            role: 'zoomout',
            label: i18nextMainBackend.t('Zoom Out'),
          },
          {
            type: 'separator',
          },
          {
            role: 'togglefullscreen',
            label: i18nextMainBackend.t('Toggle Fullscreen'),
          },
        ],
      },
      // language menu
      {
        label: i18nextMainBackend.t('Language'),
        // the interface changes, and then has the menu follow
        // (ChangeLanguageChannel)
        submenu: whitelist.buildSubmenu((language) =>
          mainWindow.webContents.send(LANGUAGE_CHANGED_CHANNEL, language),
        ),
      },
      // { role: "windowMenu" }
      {
        label: i18nextMainBackend.t('Window'),
        submenu: [
          {
            role: 'minimize',
            label: i18nextMainBackend.t('Minimize'),
          },
          ...(isMac
            ? [
                {
                  role: 'zoom',
                  label: i18nextMainBackend.t('Zoom'),
                },
                {
                  type: 'separator',
                },
                {
                  role: 'front',
                  label: i18nextMainBackend.t('Front'),
                },
              ]
            : [
                {
                  role: 'close',
                  label: i18nextMainBackend.t('Close'),
                },
              ]),
        ],
      },
      // help menu
      {
        role: 'help',
        label: i18nextMainBackend.t('Help'),
        submenu: [
          {
            label: i18nextMainBackend.t('Learn More'),
            click: async (): Promise<void> => {
              const { shell } = require('electron');
              await shell.openExternal(HOME_PAGE);
            },
          },
        ],
      },
    ];
  };

  return {
    buildMenu: function (i18nextMainBackend: i18n): Menu {
      const menu = Menu.buildFromTemplate(defaultTemplate(i18nextMainBackend));
      Menu.setApplicationMenu(menu);
      return menu;
    },
  };
};

export default MenuBuilder;
