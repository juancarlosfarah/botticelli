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

import { selectSessionLoggedIn } from '../user/UsersSlice';
import { chooseLanguage, selectCurrentUserSetting } from './SettingsSlice';

/**
 * Keeps every page and the menu in one language: the one that was chosen
 * last. Researchers find theirs again when they come back.
 */
export default function LanguageKeeper(): null {
  const dispatch = useDispatch<AppDispatch>();
  const saved = useSelector(selectCurrentUserSetting)?.language;
  const isSignedIn = useSelector(selectSessionLoggedIn);

  // when somebody signs in, too: the login page may be in another language
  useEffect(() => {
    void showLanguage(isLanguage(saved) ? saved : shownLanguage());
  }, [saved, isSignedIn]);

  useEffect(
    () => onLanguageChosen((language) => dispatch(chooseLanguage(language))),
    [],
  );

  return null;
}
