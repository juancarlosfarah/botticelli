// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ChatMessage } from '../../../shared/quiet/promptLayers';

/**
 * Sent as the first user turn to providers that require conversations to
 * start with the user, when the history starts with the Interviewer's cue.
 */
export const OPENING_USER_TURN =
  '(The participant has joined the conversation.)';

export const OPENING_USER_TURN_NOTE = `Added the user turn "${OPENING_USER_TURN}" before the first message, because this provider requires conversations to start with a user turn.`;

export type Turn = { role: 'user' | 'assistant'; texts: string[] };

/**
 * Splits composed messages into system texts (in order) and conversation
 * turns, merging consecutive messages from the same side and making sure the
 * conversation starts with a user turn.
 */
export function toTurns(messages: ChatMessage[]): {
  system: string[];
  turns: Turn[];
  notes: string[];
} {
  const system: string[] = [];
  const turns: Turn[] = [];
  for (const message of messages) {
    if (message.role === 'system') {
      system.push(message.content);
      continue;
    }
    const last = turns[turns.length - 1];
    if (last && last.role === message.role) {
      last.texts.push(message.content);
    } else {
      turns.push({ role: message.role, texts: [message.content] });
    }
  }
  const notes: string[] = [];
  if (turns.length === 0 || turns[0].role !== 'user') {
    turns.unshift({ role: 'user', texts: [OPENING_USER_TURN] });
    notes.push(OPENING_USER_TURN_NOTE);
  }
  return { system, turns, notes };
}
