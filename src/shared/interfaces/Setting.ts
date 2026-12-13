// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import Language from '@shared/enums/Language';
import type { ModelSettings } from '@shared/llm/providers';

type Setting = {
  email: string;
  language: Language;
  /** The language model that new Interviewers and Evaluators start with. */
  defaultModel?: ModelSettings | null;
};

export type PatchOneSettingParams = {
  email: string;
  language?: Language;
  defaultModel?: ModelSettings | null;
};

export default Setting;
