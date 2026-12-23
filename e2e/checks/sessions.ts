// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

import type { Database } from '../app/database';

/**
 * The conversations that the app kept, read from its database and from an
 * exported file into the same shape, without any of the app's code.
 */
export type StoredKey = {
  key: string;
  timestamp: number;
  timeOrigin: number | null;
};

export type StoredMessage = {
  id: string;
  role: 'interviewer' | 'participant';
  content: string;
  inputType: string;
  createdAt: number;
  /** How the language model was asked; null for all other messages. */
  generation: Generation | null;
  keys: StoredKey[];
};

export type Generation = {
  provider: string;
  model: string;
  responseModel?: string;
  parameters: Record<string, unknown>;
  baseUrl?: string;
  layers: { layer: string; content: string }[];
  historyMessageIds: string[];
  notes?: string[];
  requestedAt: string;
  respondedAt: string;
};

type Progress = {
  started: boolean;
  completed: boolean;
  startedAt: number | null;
  completedAt: number | null;
};

export type StoredExchange = Progress & {
  dismissed: boolean;
  dismissedAt: number | null;
  completedBy: string | null;
  messages: StoredMessage[];
};

export type StoredInteraction = Progress & { exchanges: StoredExchange[] };

export type StoredSession = {
  participant: string;
  interactions: StoredInteraction[];
};

/** SQLite holds `2026-12-23 09:30:00.125`, in UTC. */
const fromSqlite = (value: string | null): number | null =>
  value === null ? null : Date.parse(`${value.replace(' ', 'T')}Z`);

const fromIso = (value: string | null): number | null =>
  value === null ? null : Date.parse(value);

const byTime = (a: StoredMessage, b: StoredMessage): number =>
  a.createdAt - b.createdAt;

const byTimestamp = (a: StoredKey, b: StoredKey): number =>
  a.timestamp - b.timestamp;

type Flags = Record<'started' | 'completed' | 'dismissed', number> &
  Record<'startedAt' | 'completedAt' | 'dismissedAt', string | null>;

const progress = (row: Flags): Progress => ({
  started: Boolean(row.started),
  completed: Boolean(row.completed),
  startedAt: fromSqlite(row.startedAt),
  completedAt: fromSqlite(row.completedAt),
});

/** Every session in the app's database, by participant and in order. */
export async function sessionsInDatabase(
  database: Database,
): Promise<StoredSession[]> {
  const [interactions, exchanges, messages, keys] = await Promise.all([
    database.all<Flags & { id: string; participant: string; name: string }>(
      `SELECT interaction.*, agent.id AS participant, agent.name AS name
         FROM interaction JOIN agent ON agent.id = interaction.participantId
        ORDER BY agent.name, interaction."order"`,
    ),
    database.all<
      Flags & { id: string; interactionId: string; completedBy: string | null }
    >('SELECT * FROM exchange ORDER BY "order"'),
    database.all<{
      id: string;
      exchangeId: string;
      senderId: string;
      content: string;
      inputType: string;
      createdAt: string;
      generation: string | null;
    }>('SELECT * FROM message ORDER BY rowid'),
    database.all<StoredKey & { messageId: string }>(
      'SELECT * FROM event ORDER BY rowid',
    ),
  ]);

  const sessions = new Map<string, StoredSession>();
  for (const interaction of interactions) {
    const { participant, name } = interaction;
    const session = sessions.get(participant) ?? {
      participant: name,
      interactions: [],
    };
    sessions.set(participant, session);
    session.interactions.push({
      ...progress(interaction),
      exchanges: exchanges
        .filter(({ interactionId }) => interactionId === interaction.id)
        .map((exchange) => ({
          ...progress(exchange),
          dismissed: Boolean(exchange.dismissed),
          dismissedAt: fromSqlite(exchange.dismissedAt),
          completedBy: exchange.completedBy,
          messages: messages
            .filter(({ exchangeId }) => exchangeId === exchange.id)
            .map(({ id, senderId, content, inputType, ...message }) => ({
              id,
              role:
                senderId === participant
                  ? ('participant' as const)
                  : ('interviewer' as const),
              content,
              inputType,
              createdAt: fromSqlite(message.createdAt) as number,
              generation: message.generation && JSON.parse(message.generation),
              keys: keys
                .filter(({ messageId }) => messageId === id)
                .map(({ key, timestamp, timeOrigin }) => ({
                  key,
                  timestamp,
                  timeOrigin,
                }))
                .sort(byTimestamp),
            }))
            .sort(byTime),
        })),
    });
  }
  return [...sessions.values()];
}

type ExportedProgress = Record<'started' | 'completed', boolean> &
  Record<'startedAt' | 'completedAt', string | null>;

/** The parts of an experiment file that hold conversations. */
type Exported = {
  participants: { key: string; name: string }[];
  sessions: {
    participant: string;
    interactions: (ExportedProgress & {
      exchanges: (ExportedProgress & {
        dismissed: boolean;
        dismissedAt: string | null;
        completedBy: string | null;
        messages: (Omit<StoredMessage, 'keys' | 'createdAt' | 'generation'> & {
          createdAt: string;
          generation?: Generation;
          keystrokes?: (StoredKey & { createdAt: string })[];
        })[];
      })[];
    })[];
  }[];
};

const exportedProgress = (item: ExportedProgress): Progress => ({
  started: item.started,
  completed: item.completed,
  startedAt: fromIso(item.startedAt),
  completedAt: fromIso(item.completedAt),
});

/** Every session in an exported file, by participant and in order. */
export function sessionsInFile(file: string): StoredSession[] {
  const content = JSON.parse(fs.readFileSync(file, 'utf8')) as Exported;
  return content.sessions
    .map(({ participant, interactions }) => ({
      participant:
        content.participants.find(({ key }) => key === participant)?.name ??
        participant,
      interactions: interactions.map((interaction) => ({
        ...exportedProgress(interaction),
        exchanges: interaction.exchanges.map((exchange) => ({
          ...exportedProgress(exchange),
          dismissed: exchange.dismissed,
          dismissedAt: fromIso(exchange.dismissedAt),
          completedBy: exchange.completedBy,
          messages: exchange.messages.map(
            ({ createdAt, generation, keystrokes, ...message }) => ({
              ...message,
              createdAt: fromIso(createdAt) as number,
              generation: generation ?? null,
              keys: (keystrokes ?? []).map(
                ({ key, timestamp, timeOrigin }) => ({
                  key,
                  timestamp,
                  timeOrigin,
                }),
              ),
            }),
          ),
        })),
      })),
    }))
    .sort((a, b) => (a.participant < b.participant ? -1 : 1));
}
