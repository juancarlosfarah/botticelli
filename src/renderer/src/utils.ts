// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only

export const openSidebar = (): void => {
  document.body.style.overflow = 'hidden';
  document.documentElement.style.setProperty('--SideNavigation-slideIn', '1');
};

export const closeSidebar = (): void => {
  document.documentElement.style.removeProperty('--SideNavigation-slideIn');
  document.body.style.removeProperty('overflow');
};

export const toggleSidebar = (): void => {
  const slideIn = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue('--SideNavigation-slideIn');
  if (slideIn) {
    closeSidebar();
  } else {
    openSidebar();
  }
};
