// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

function isAssistant(type: string): boolean {
  return type === 'HumanAssistant' || type === 'ArtificialAssistant';
}

export default isAssistant;
