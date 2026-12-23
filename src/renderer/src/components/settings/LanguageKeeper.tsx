// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  onLanguageChosen,
  showLanguage,
  shownLanguage,
} from '@renderer/services/language';
import { AppDispatch } from '@renderer/store';
import { isLanguage } from '@shared/locales/whitelist';

import { chooseLanguage, selectCurrentUserSetting } from './SettingsSlice';

/**
 * Keeps every page and the menu in one language: the one that was chosen
 * last. Researchers find theirs again when they come back.
 */
export default function LanguageKeeper(): null {
  const dispatch = useDispatch<AppDispatch>();
  const saved = useSelector(selectCurrentUserSetting)?.language;

  useEffect(() => {
    void showLanguage(isLanguage(saved) ? saved : shownLanguage());
  }, [saved]);

  useEffect(
    () => onLanguageChosen((language) => dispatch(chooseLanguage(language))),
    [],
  );

  return null;
}
