// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

// Requests and responses of the experiment file channels. Paths on disk are
// chosen in the main process (with the system's file dialogs) and never sent
// to the renderer.

type Failure = { ok: false; error: string; errors?: string[] };
type Canceled = { ok: true; canceled: true };

export type ExportExperimentParams = {
  id: string;
  /** Include the participants and their conversations. */
  sessions?: boolean;
  /** Include keystroke timings (with sessions only). */
  keystrokes?: boolean;
  /** Replace participant names with P01, P02, … */
  pseudonymize?: boolean;
};

export type ExportExperimentResponse =
  | Canceled
  | { ok: true; canceled: false; fileName: string }
  | Failure;

export type ImportExperimentParams = { email: string };

export type LoadExampleExperimentParams = { email: string; example: string };

export type ImportExperimentResponse =
  | Canceled
  | {
      ok: true;
      canceled: false;
      experiment: { id: string; name: string };
      notices: string[];
    }
  | Failure;

export type AddExperimentParticipantsParams = {
  experimentId: string;
  participants: string[];
  email: string;
};

export type AddExperimentParticipantsResponse =
  | { ok: true; added: number }
  | Failure;
