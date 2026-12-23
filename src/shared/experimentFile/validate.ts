// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { isProviderKind, normalizeBaseUrl } from '../llm/providers';
import {
  EXPERIMENT_FILE_FORMAT,
  EXPERIMENT_FILE_SCHEMA_VERSION,
  ExperimentFile,
  FileAgent,
  FileCriterion,
  FileExchange,
  FileInputType,
  FileInteraction,
  FileModel,
  FileTriggers,
  INPUT_TYPES,
} from './format';

export type ValidationResult =
  | { ok: true; file: ExperimentFile }
  | { ok: false; errors: string[] };

const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const MAX_ERRORS = 50;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Checks a parsed experiment file and fills in the optional fields, so that
 * hand-written files can leave out empty texts. The configuration is checked
 * strictly, since it is imported; participants and sessions, which are only
 * exported, are checked for their overall shape.
 */
export function validateExperimentFile(value: unknown): ValidationResult {
  const errors: string[] = [];
  const fail = (path: string, message: string): void => {
    if (errors.length < MAX_ERRORS) {
      errors.push(`${path}: ${message}`);
    }
  };

  if (!isObject(value)) {
    return { ok: false, errors: ['The file does not contain a JSON object.'] };
  }
  if (value.format !== EXPERIMENT_FILE_FORMAT) {
    return {
      ok: false,
      errors: [
        `This is not a Botticelli experiment file (format must be "${EXPERIMENT_FILE_FORMAT}").`,
      ],
    };
  }
  const version = value.schemaVersion;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return {
      ok: false,
      errors: ['schemaVersion: must be a whole number from 1.'],
    };
  }
  if (version > EXPERIMENT_FILE_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        `This file uses version ${version} of the format, but this version of Botticelli reads up to version ${EXPERIMENT_FILE_SCHEMA_VERSION}. Update Botticelli to open it.`,
      ],
    };
  }

  // ---- helpers
  const text = (
    object: Json,
    field: string,
    path: string,
    required = false,
  ): string => {
    const raw = object[field];
    if (raw === undefined || raw === null) {
      if (required) fail(`${path}.${field}`, 'is required');
      return '';
    }
    if (typeof raw !== 'string') {
      fail(`${path}.${field}`, 'must be a string');
      return '';
    }
    return raw;
  };
  const count = (
    object: Json,
    field: string,
    path: string,
  ): number | undefined => {
    const raw = object[field];
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
      fail(`${path}.${field}`, 'must be a whole number, 0 or more');
      return undefined;
    }
    return raw === 0 ? undefined : raw;
  };
  const list = (object: Json, field: string, path: string): unknown[] => {
    const raw = object[field];
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) {
      fail(`${path}.${field}`, 'must be an array');
      return [];
    }
    return raw;
  };
  const keyed = <T>(
    field: string,
    read: (item: Json, path: string, key: string) => T,
  ): { items: T[]; keys: Set<string> } => {
    const items: T[] = [];
    const keys = new Set<string>();
    list(value, field, '$').forEach((item, index) => {
      const path = `${field}[${index}]`;
      if (!isObject(item)) {
        fail(path, 'must be an object');
        return;
      }
      const key = item.key;
      if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
        fail(
          `${path}.key`,
          'must be a short name of letters, digits, ".", "_" or "-"',
        );
        return;
      }
      if (keys.has(key)) {
        fail(`${path}.key`, `"${key}" is used twice`);
        return;
      }
      keys.add(key);
      items.push(read(item, path, key));
    });
    return { items, keys };
  };
  const id = (item: Json): { id?: string } =>
    typeof item.id === 'string' && item.id ? { id: item.id } : {};
  const reference = (
    keys: Set<string>,
    raw: unknown,
    path: string,
    what: string,
  ): string => {
    if (typeof raw !== 'string' || !keys.has(raw)) {
      fail(path, `must be the key of one of the ${what}`);
      return '';
    }
    return raw;
  };

  const model = (raw: unknown, path: string): FileModel | undefined => {
    if (raw === undefined || raw === null) return undefined;
    if (!isObject(raw)) {
      fail(path, 'must be an object');
      return undefined;
    }
    if (!isProviderKind(raw.provider)) {
      fail(
        `${path}.provider`,
        'must be "openai", "anthropic", "google" or "openai-compatible"',
      );
      return undefined;
    }
    if (typeof raw.model !== 'string' || !raw.model.trim()) {
      fail(`${path}.model`, 'must be a model ID');
      return undefined;
    }
    const result: FileModel = {
      provider: raw.provider,
      model: raw.model.trim(),
    };
    if (raw.parameters !== undefined && raw.parameters !== null) {
      if (!isObject(raw.parameters)) {
        fail(`${path}.parameters`, 'must be an object');
      } else {
        const parameters: FileModel['parameters'] = {};
        const range = (name: 'temperature' | 'topP', max: number): void => {
          const number = (raw.parameters as Json)[name];
          if (number === undefined || number === null) return;
          if (typeof number !== 'number' || number < 0 || number > max) {
            fail(
              `${path}.parameters.${name}`,
              `must be a number from 0 to ${max}`,
            );
          } else {
            parameters[name] = number;
          }
        };
        range('temperature', 2);
        range('topP', 1);
        const maxTokens = (raw.parameters as Json).maxTokens;
        if (maxTokens !== undefined && maxTokens !== null) {
          if (
            typeof maxTokens !== 'number' ||
            !Number.isInteger(maxTokens) ||
            maxTokens < 1
          ) {
            fail(
              `${path}.parameters.maxTokens`,
              'must be a whole number from 1',
            );
          } else {
            parameters.maxTokens = maxTokens;
          }
        }
        if (Object.keys(parameters).length) result.parameters = parameters;
      }
    }
    if (raw.baseUrl !== undefined && raw.baseUrl !== null) {
      if (raw.provider !== 'openai-compatible') {
        fail(`${path}.baseUrl`, 'is only used with "openai-compatible"');
      } else if (typeof raw.baseUrl !== 'string') {
        fail(`${path}.baseUrl`, 'must be a URL');
      } else {
        try {
          result.baseUrl = normalizeBaseUrl(raw.baseUrl);
        } catch (error) {
          fail(`${path}.baseUrl`, (error as Error).message);
        }
      }
    }
    return result;
  };

  const agent = (item: Json, path: string, key: string): FileAgent => {
    const result: FileAgent = {
      key,
      ...id(item),
      name: text(item, 'name', path, true),
      prompt: text(item, 'prompt', path),
    };
    const settings = model(item.model, `${path}.model`);
    if (settings) result.model = settings;
    return result;
  };

  // ---- configuration
  const interviewers = keyed('interviewers', agent);
  const evaluators = keyed('evaluators', agent);

  const criteria = keyed('criteria', (item, path, key): FileCriterion => {
    const criterion = text(item, 'criterion', path, true);
    if (!criterion.trim()) fail(`${path}.criterion`, 'must not be empty');
    return {
      key,
      ...id(item),
      name: text(item, 'name', path),
      description: text(item, 'description', path),
      criterion,
      evaluator: reference(
        evaluators.keys,
        item.evaluator,
        `${path}.evaluator`,
        'evaluators',
      ),
    };
  });

  const exchanges = keyed('exchanges', (item, path, key): FileExchange => {
    const inputType = item.inputType ?? 'text';
    if (!INPUT_TYPES.includes(inputType as FileInputType)) {
      fail(`${path}.inputType`, `must be one of ${INPUT_TYPES.join(', ')}`);
    }
    const interviewer =
      item.interviewer === null || item.interviewer === undefined
        ? null
        : reference(
            interviewers.keys,
            item.interviewer,
            `${path}.interviewer`,
            'interviewers',
          );

    const triggers: FileTriggers = {};
    if (item.triggers !== undefined && item.triggers !== null) {
      if (!isObject(item.triggers)) {
        fail(`${path}.triggers`, 'must be an object');
      } else {
        const replies = count(item.triggers, 'replies', `${path}.triggers`);
        const seconds = count(item.triggers, 'seconds', `${path}.triggers`);
        if (replies) triggers.replies = replies;
        if (seconds) triggers.seconds = seconds;
        const keys = list(item.triggers, 'criteria', `${path}.triggers`).map(
          (raw, index) =>
            reference(
              criteria.keys,
              raw,
              `${path}.triggers.criteria[${index}]`,
              'criteria',
            ),
        );
        if (keys.length) triggers.criteria = keys;
      }
    }
    const replyLimit = count(item, 'replyLimit', path);
    return {
      key,
      ...id(item),
      name: text(item, 'name', path, true),
      description: text(item, 'description', path),
      cue: text(item, 'cue', path),
      prompt: text(item, 'prompt', path),
      inputType: inputType as FileInputType,
      interviewer,
      triggers,
      ...(replyLimit ? { replyLimit } : {}),
      messageOnComplete: text(item, 'messageOnComplete', path),
      messageOnReplyLimit: text(item, 'messageOnReplyLimit', path),
    };
  });

  const interactions = keyed(
    'interactions',
    (item, path, key): FileInteraction => ({
      key,
      ...id(item),
      name: text(item, 'name', path, true),
      description: text(item, 'description', path),
      prompt: text(item, 'prompt', path),
      participantInstructions: text(item, 'participantInstructions', path),
      participantInstructionsOnComplete: text(
        item,
        'participantInstructionsOnComplete',
        path,
      ),
      exchanges: list(item, 'exchanges', path).map((raw, index) =>
        reference(
          exchanges.keys,
          raw,
          `${path}.exchanges[${index}]`,
          'exchanges',
        ),
      ),
    }),
  );

  let experiment: ExperimentFile['experiment'] = {
    name: '',
    description: '',
    prompt: '',
    interactions: [],
  };
  if (!isObject(value.experiment)) {
    fail('experiment', 'is required and must be an object');
  } else {
    const raw = value.experiment;
    experiment = {
      ...id(raw),
      name: text(raw, 'name', 'experiment', true),
      description: text(raw, 'description', 'experiment'),
      prompt: text(raw, 'prompt', 'experiment'),
      interactions: list(raw, 'interactions', 'experiment').map((key, index) =>
        reference(
          interactions.keys,
          key,
          `experiment.interactions[${index}]`,
          'interactions',
        ),
      ),
    };
  }

  // ---- exported data (not imported): overall shape only
  const participants = keyed('participants', (item, path, key) => {
    if (item.kind !== 'human' && item.kind !== 'artificial') {
      fail(`${path}.kind`, 'must be "human" or "artificial"');
    }
    return {
      key,
      ...id(item),
      kind:
        item.kind === 'artificial'
          ? ('artificial' as const)
          : ('human' as const),
      name: text(item, 'name', path),
      description: text(item, 'description', path),
      prompt: text(item, 'prompt', path),
    };
  });
  const sessions = list(value, 'sessions', '$');
  sessions.forEach((session, index) => {
    const path = `sessions[${index}]`;
    if (!isObject(session)) {
      fail(path, 'must be an object');
      return;
    }
    reference(
      participants.keys,
      session.participant,
      `${path}.participant`,
      'participants',
    );
    if (!Array.isArray(session.interactions)) {
      fail(`${path}.interactions`, 'must be an array');
    }
  });

  if (errors.length) {
    return { ok: false, errors };
  }

  const file: ExperimentFile = {
    format: EXPERIMENT_FILE_FORMAT,
    schemaVersion: version,
    ...(typeof value.exportedAt === 'string'
      ? { exportedAt: value.exportedAt }
      : {}),
    ...(isObject(value.generator) &&
    typeof value.generator.name === 'string' &&
    typeof value.generator.version === 'string'
      ? {
          generator: {
            name: value.generator.name,
            version: value.generator.version,
          },
        }
      : {}),
    experiment,
    interviewers: interviewers.items,
    evaluators: evaluators.items,
    criteria: criteria.items,
    exchanges: exchanges.items,
    interactions: interactions.items,
    ...(value.participants !== undefined
      ? { participants: participants.items }
      : {}),
    ...(value.sessions !== undefined
      ? { sessions: sessions as ExperimentFile['sessions'] }
      : {}),
  };
  return { ok: true, file };
}

/** Parses and validates the text of an experiment file. */
export function parseExperimentFile(text: string): ValidationResult {
  let value: unknown;
  try {
    // some editors begin a file with a byte order mark
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] };
  }
  return validateExperimentFile(value);
}
