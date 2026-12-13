// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ModelParameters } from '../llm/providers';
import type { GenerationRecord } from '../quiet/generation';

/**
 * The Botticelli experiment file: one JSON document holding an Experiment's
 * configuration (the QuIET components and every prompt layer) and,
 * optionally, its participants' conversations and keystroke timings.
 * Documented in docs/experiment-file-format.md; JSON Schema in
 * docs/schema/botticelli-experiment-1.schema.json.
 *
 * Components refer to one another by `key`, a short name unique within its
 * list (e.g. an Exchange names its Interviewer by the Interviewer's key).
 * API keys, e-mail addresses and other settings of the app are never part
 * of a file.
 */
export const EXPERIMENT_FILE_FORMAT = 'botticelli-experiment';

/** The version this app writes, and the newest it can read. */
export const EXPERIMENT_FILE_SCHEMA_VERSION = 1;

export const EXPERIMENT_FILE_EXTENSION = '.botticelli.json';

export const INPUT_TYPES = ['text', 'voice', 'scale'] as const;
export type FileInputType = (typeof INPUT_TYPES)[number];

/** A language model; when absent, the model built into the app is used. */
export type FileModel = {
  provider: string;
  model: string;
  parameters?: ModelParameters;
  /** OpenAI-compatible servers only. */
  baseUrl?: string;
};

/** An Interviewer or an Evaluator. */
export type FileAgent = {
  key: string;
  /** Its ID in the database it was exported from (informative). */
  id?: string;
  name: string;
  /** The Interviewer prompt, or the Evaluator's instructions. */
  prompt: string;
  model?: FileModel;
};

/** An LLM-judged Trigger: an Evaluator decides whether a criterion is met. */
export type FileCriterion = {
  key: string;
  id?: string;
  name: string;
  description: string;
  criterion: string;
  /** Key of an Evaluator. */
  evaluator: string;
};

/** When an Exchange's Trigger fires; any one condition suffices. */
export type FileTriggers = {
  /** After this many participant replies. */
  replies?: number;
  /** This many seconds after the Exchange starts. */
  seconds?: number;
  /** Keys of criteria, each judged by its Evaluator after every reply. */
  criteria?: string[];
};

export type FileExchange = {
  key: string;
  id?: string;
  name: string;
  description: string;
  /** The opening message, shown verbatim (Markdown). */
  cue: string;
  /** The Exchange prompt. */
  prompt: string;
  inputType: FileInputType;
  /** Key of an Interviewer, or null. */
  interviewer: string | null;
  triggers: FileTriggers;
  /** The participant cannot reply more than this many times. */
  replyLimit?: number;
  /** Shown to the participant when the Trigger fires. */
  messageOnComplete: string;
  /** Shown to the participant when the reply limit is reached. */
  messageOnReplyLimit: string;
};

export type FileInteraction = {
  key: string;
  id?: string;
  name: string;
  description: string;
  /** The Interaction prompt. */
  prompt: string;
  participantInstructions: string;
  participantInstructionsOnComplete: string;
  /** Keys of the Exchanges, in order. */
  exchanges: string[];
};

export type FileParticipant = {
  key: string;
  id?: string;
  kind: 'human' | 'artificial';
  name: string;
  description: string;
  /** The Participant prompt. */
  prompt: string;
};

export type FileKeystroke = {
  key: string;
  /** The key event's DOM timeStamp: milliseconds since the page loaded. */
  timestamp: number;
  /** performance.timeOrigin of that page, in ms since 1970, when recorded. */
  timeOrigin: number | null;
  /** When the key press was saved (after the message was sent). */
  createdAt: string | null;
};

export type FileMessage = {
  id: string;
  role: 'interviewer' | 'participant';
  content: string;
  inputType: FileInputType;
  createdAt: string | null;
  /** What was sent to the language model to generate this message. */
  generation?: GenerationRecord;
  keystrokes?: FileKeystroke[];
};

type InteractionChanges = Partial<
  Pick<
    FileInteraction,
    | 'name'
    | 'description'
    | 'prompt'
    | 'participantInstructions'
    | 'participantInstructionsOnComplete'
  >
>;

type ExchangeChanges = Partial<Omit<FileExchange, 'key' | 'id'>>;

export type FileSessionExchange = {
  id?: string;
  /** Key of the Exchange it was created from, or null. */
  exchange: string | null;
  order: number;
  /** Settings that differ from that Exchange's (edited after creation). */
  changes?: ExchangeChanges;
  started: boolean;
  completed: boolean;
  dismissed: boolean;
  startedAt: string | null;
  completedAt: string | null;
  dismissedAt: string | null;
  /** What completed the Exchange: "replies", "time", "criterion" or "manual". */
  completedBy: string | null;
  messages: FileMessage[];
};

export type FileSessionInteraction = {
  id?: string;
  /** Key of the Interaction it was created from, or null. */
  interaction: string | null;
  order: number;
  changes?: InteractionChanges;
  started: boolean;
  completed: boolean;
  startedAt: string | null;
  completedAt: string | null;
  exchanges: FileSessionExchange[];
};

/** One participant's Interactions in the Experiment. */
export type FileSession = {
  /** Key of a participant. */
  participant: string;
  interactions: FileSessionInteraction[];
};

export type ExperimentFile = {
  format: typeof EXPERIMENT_FILE_FORMAT;
  schemaVersion: number;
  exportedAt?: string;
  generator?: { name: string; version: string };
  experiment: {
    id?: string;
    name: string;
    description: string;
    /** The Experiment prompt. */
    prompt: string;
    /** Keys of the Interactions, in order. */
    interactions: string[];
  };
  interviewers: FileAgent[];
  evaluators: FileAgent[];
  criteria: FileCriterion[];
  exchanges: FileExchange[];
  interactions: FileInteraction[];
  participants?: FileParticipant[];
  sessions?: FileSession[];
};

/** A short key from a name, e.g. "Likert: Self-Touch" → "likert-self-touch". */
export function slugKey(name: string, fallback: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}
