// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ADD_EXPERIMENT_PARTICIPANTS_CHANNEL,
  EXPORT_EXPERIMENT_CHANNEL,
  IMPORT_EXPERIMENT_CHANNEL,
  LOAD_EXAMPLE_EXPERIMENT_CHANNEL,
} from '@shared/channels';
import {
  EXPERIMENT_FILE_EXTENSION,
  slugKey,
} from '@shared/experimentFile/format';
import {
  parseExperimentFile,
  validateExperimentFile,
} from '@shared/experimentFile/validate';
import {
  AddExperimentParticipantsParams,
  AddExperimentParticipantsResponse,
  ExportExperimentParams,
  ExportExperimentResponse,
  ImportExperimentParams,
  ImportExperimentResponse,
  LoadExampleExperimentParams,
} from '@shared/interfaces/ExperimentFile';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { redactSecrets } from '@shared/redact';
import { BrowserWindow, IpcMainEvent, app, dialog } from 'electron';
import log from 'electron-log/main';
import { promises as fs } from 'fs';
import { basename, join } from 'path';

import riphCaseStudy from '../../../../examples/riph-case-study.botticelli.json';
import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { Experiment } from '../../entity/Experiment';
import { Interaction } from '../../entity/Interaction';
import { applyImportPlan } from '../../experimentFile/applyImport';
import {
  ExperimentNode,
  buildExperimentFile,
} from '../../experimentFile/buildExperimentFile';
import { planExperimentImport } from '../../experimentFile/planImport';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { addParticipantsToExperiment } from '../../quiet/instantiate';

/** Experiments built into the app, by name. */
export const EXAMPLE_EXPERIMENTS: Record<string, unknown> = {
  'riph-case-study': riphCaseStudy,
};

const MAX_IMPORT_BYTES = 200 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FILTERS = [{ name: 'Botticelli experiment', extensions: ['json'] }];

class UserError extends Error {
  constructor(
    message: string,
    readonly errors?: string[],
  ) {
    super(message);
  }
}

const requireEmail = (email: unknown): string => {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email)) {
    throw new UserError('Sign in first.');
  }
  return email;
};

abstract class ExperimentFileChannel<Params, Response> implements IpcChannel {
  abstract getName(): string;
  protected abstract respond(
    event: IpcMainEvent,
    params: Params | undefined,
  ): Promise<Response>;

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<Params>,
  ): Promise<void> {
    const responseChannel =
      request?.responseChannel || `${this.getName()}:response`;
    let response: Response | { ok: false; error: string; errors?: string[] };
    try {
      response = await this.respond(event, request?.params);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      response = {
        ok: false,
        error: redactSecrets(message),
        ...(error instanceof UserError && error.errors
          ? { errors: error.errors }
          : {}),
      };
      if (!(error instanceof UserError)) {
        log.error(`${this.getName()} failed:`, error);
      }
    }
    event.sender.send(responseChannel, response);
  }
}

/** Loads an Experiment with everything its file holds. */
async function loadForExport(
  id: string,
  withSessions: boolean,
  withKeystrokes: boolean,
): Promise<ExperimentNode | null> {
  const manager = AppDataSource.manager;
  // eager relations are turned off and the parts are loaded in separate
  // queries: joined in one query, an Experiment's templates, participants
  // and sessions would multiply into a very large result
  const experiment = await manager.findOne(Experiment, {
    where: { id },
    relations: {
      interactionTemplates: {
        interactionTemplate: {
          exchangeTemplates: {
            exchangeTemplate: {
              assistant: true,
              triggers: { evaluator: true },
            },
          },
        },
      },
    },
    loadEagerRelations: false,
  });
  if (!experiment) {
    return null;
  }
  if (!withSessions) {
    return { ...experiment, participants: [], interactions: [] };
  }
  const withParticipants = await manager.findOne(Experiment, {
    where: { id },
    relations: { participants: true },
    loadEagerRelations: false,
  });
  const interactions = await manager.find(Interaction, {
    where: { experiment: { id } },
    relations: { participant: true, template: true },
    loadEagerRelations: false,
  });
  for (const interaction of interactions) {
    interaction.exchanges = await manager.find(Exchange, {
      where: { interaction: { id: interaction.id } },
      relations: {
        template: true,
        assistant: true,
        triggers: { evaluator: true },
        messages: { sender: true, keyPressEvents: withKeystrokes },
      },
      loadEagerRelations: false,
    });
  }
  return {
    ...experiment,
    participants: withParticipants?.participants ?? [],
    interactions,
  };
}

/** Saves an Experiment to a file the person chooses. */
export class ExportExperimentChannel extends ExperimentFileChannel<
  ExportExperimentParams,
  ExportExperimentResponse
> {
  getName(): string {
    return EXPORT_EXPERIMENT_CHANNEL;
  }

  protected async respond(
    event: IpcMainEvent,
    params: ExportExperimentParams | undefined,
  ): Promise<ExportExperimentResponse> {
    if (!params || typeof params.id !== 'string') {
      throw new UserError('No experiment to export.');
    }
    const options = {
      sessions: Boolean(params.sessions),
      keystrokes: Boolean(params.sessions && params.keystrokes),
      pseudonymize: Boolean(params.pseudonymize),
    };
    const experiment = await loadForExport(
      params.id,
      options.sessions,
      options.keystrokes,
    );
    if (!experiment) {
      throw new UserError('Experiment not found.');
    }
    const file = buildExperimentFile(experiment, options, {
      name: 'Botticelli',
      version: app.getVersion(),
    });

    const window = BrowserWindow.fromWebContents(event.sender);
    const defaultPath = join(
      app.getPath('documents'),
      `${slugKey(
        experiment.name ?? '',
        'experiment',
      )}${EXPERIMENT_FILE_EXTENSION}`,
    );
    const dialogOptions = { defaultPath, filters: FILTERS };
    const { canceled, filePath } = window
      ? await dialog.showSaveDialog(window, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);
    if (canceled || !filePath) {
      return { ok: true, canceled: true };
    }
    await fs.writeFile(filePath, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
    log.info(
      `exported experiment ${params.id} (sessions: ${options.sessions}, keystrokes: ${options.keystrokes}, pseudonymized: ${options.pseudonymize})`,
    );
    return { ok: true, canceled: false, fileName: basename(filePath) };
  }
}

async function importFile(
  value: unknown,
  email: string,
): Promise<ImportExperimentResponse> {
  const result =
    typeof value === 'string'
      ? parseExperimentFile(value)
      : validateExperimentFile(value);
  if (!result.ok) {
    throw new UserError('This file cannot be imported.', result.errors);
  }
  const plan = planExperimentImport(result.file);
  const experiment = await AppDataSource.transaction((manager) =>
    applyImportPlan(manager, plan, email),
  );
  log.info(`imported experiment ${experiment.id}`);
  return {
    ok: true,
    canceled: false,
    experiment: { id: experiment.id, name: experiment.name },
    notices: plan.notices,
  };
}

/** Creates an Experiment from a file the person chooses. */
export class ImportExperimentChannel extends ExperimentFileChannel<
  ImportExperimentParams,
  ImportExperimentResponse
> {
  getName(): string {
    return IMPORT_EXPERIMENT_CHANNEL;
  }

  protected async respond(
    event: IpcMainEvent,
    params: ImportExperimentParams | undefined,
  ): Promise<ImportExperimentResponse> {
    const email = requireEmail(params?.email);
    const window = BrowserWindow.fromWebContents(event.sender);
    const options = {
      properties: ['openFile' as const],
      filters: FILTERS,
    };
    const { canceled, filePaths } = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    if (canceled || !filePaths.length) {
      return { ok: true, canceled: true };
    }
    const { size } = await fs.stat(filePaths[0]);
    if (size > MAX_IMPORT_BYTES) {
      throw new UserError('This file is too large to be an experiment file.');
    }
    return importFile(await fs.readFile(filePaths[0], 'utf8'), email);
  }
}

/** Creates an Experiment from one of the examples built into the app. */
export class LoadExampleExperimentChannel extends ExperimentFileChannel<
  LoadExampleExperimentParams,
  ImportExperimentResponse
> {
  getName(): string {
    return LOAD_EXAMPLE_EXPERIMENT_CHANNEL;
  }

  protected async respond(
    _event: IpcMainEvent,
    params: LoadExampleExperimentParams | undefined,
  ): Promise<ImportExperimentResponse> {
    const email = requireEmail(params?.email);
    const example =
      typeof params?.example === 'string'
        ? EXAMPLE_EXPERIMENTS[params.example]
        : undefined;
    if (!example) {
      throw new UserError('Unknown example.');
    }
    return importFile(example, email);
  }
}

/** Adds participants to an Experiment, each with their own Interactions. */
export class AddExperimentParticipantsChannel extends ExperimentFileChannel<
  AddExperimentParticipantsParams,
  AddExperimentParticipantsResponse
> {
  getName(): string {
    return ADD_EXPERIMENT_PARTICIPANTS_CHANNEL;
  }

  protected async respond(
    _event: IpcMainEvent,
    params: AddExperimentParticipantsParams | undefined,
  ): Promise<AddExperimentParticipantsResponse> {
    const email = requireEmail(params?.email);
    if (
      typeof params?.experimentId !== 'string' ||
      !Array.isArray(params.participants) ||
      !params.participants.every((id) => typeof id === 'string')
    ) {
      throw new UserError('Choose the participants to add.');
    }
    const added = await AppDataSource.transaction((manager) =>
      addParticipantsToExperiment(
        manager,
        params.experimentId,
        params.participants,
        email,
      ),
    );
    return { ok: true, added };
  }
}
