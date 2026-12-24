// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  EXPERIMENT_FILE_FORMAT,
  EXPERIMENT_FILE_SCHEMA_VERSION,
  ExperimentFile,
  FileAgent,
  FileCriterion,
  FileExchange,
  FileInputType,
  FileInteraction,
  FileKeystroke,
  FileMessage,
  FileModel,
  FileParticipant,
  FileSession,
  FileSessionExchange,
  FileSessionInteraction,
  INPUT_TYPES,
  slugKey,
} from '../../shared/experimentFile/format';
import {
  isProviderKind,
  resolveModelSettings,
} from '../../shared/llm/providers';
import type { GenerationRecord } from '../../shared/quiet/generation';

// Structural views of the entities, as loaded with their relations, so that
// the file can be built (and tested) without a database.

type Timestamp = Date | string | null | undefined;

export type AgentNode = {
  id: string;
  name?: string;
  description?: string;
  modelInstructions?: string;
  type?: string;
  provider?: string | null;
  model?: string | null;
  parameters?: unknown;
  baseUrl?: string | null;
};

export type TriggerNode = {
  id: string;
  name?: string;
  description?: string;
  criteria?: string;
  evaluator?: AgentNode | null;
};

type ExchangeSettings = {
  name?: string;
  description?: string;
  instructions?: string;
  cue?: string;
  inputType?: string;
  softLimit?: number;
  hardLimit?: number;
  timeLimit?: number;
  participantInstructionsOnComplete?: string;
  participantInstructionsOnHardComplete?: string;
  assistant?: AgentNode | null;
  triggers?: TriggerNode[] | null;
};

export type ExchangeTemplateNode = ExchangeSettings & { id: string };

type InteractionSettings = {
  name?: string;
  description?: string;
  modelInstructions?: string;
  participantInstructions?: string;
  participantInstructionsOnComplete?: string;
};

export type InteractionTemplateNode = InteractionSettings & {
  id: string;
  exchangeTemplates?:
    | { order?: number; exchangeTemplate?: ExchangeTemplateNode | null }[]
    | null;
};

export type KeyPressNode = {
  key?: string;
  timestamp?: number;
  timeOrigin?: number | null;
  createdAt?: Timestamp;
};

export type MessageNode = {
  id: string;
  content?: string;
  inputType?: string;
  createdAt?: Timestamp;
  sender?: AgentNode | string | null;
  generation?: GenerationRecord | null;
  keyPressEvents?: KeyPressNode[] | null;
};

export type ExchangeNode = ExchangeSettings & {
  id: string;
  order?: number | null;
  started?: boolean;
  completed?: boolean;
  dismissed?: boolean;
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  dismissedAt?: Timestamp;
  completedBy?: string | null;
  template?: { id: string } | null;
  messages?: MessageNode[] | null;
};

export type InteractionNode = InteractionSettings & {
  id: string;
  order?: number;
  started?: boolean;
  completed?: boolean;
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  participant?: AgentNode | null;
  template?: { id: string } | null;
  exchanges?: ExchangeNode[] | null;
};

export type ExperimentNode = {
  id: string;
  name?: string;
  description?: string;
  modelInstructions?: string;
  interactionTemplates?:
    | { order?: number; interactionTemplate?: InteractionTemplateNode | null }[]
    | null;
  participants?: AgentNode[] | null;
  interactions?: InteractionNode[] | null;
};

export type ExportOptions = {
  /** Include the participants and their conversations. */
  sessions?: boolean;
  /** Include keystroke timings (with sessions only). */
  keystrokes?: boolean;
  /** Replace participant names with P01, P02, … and leave out descriptions. */
  pseudonymize?: boolean;
};

const iso = (value: Timestamp): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const byOrder = <T extends { order?: number | null }>(items: T[]): T[] =>
  [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const inputTypeOf = (value: string | undefined): FileInputType =>
  INPUT_TYPES.includes(value as FileInputType)
    ? (value as FileInputType)
    : 'text';

/** Gives each component a readable key, unique within its list. */
class Keys {
  private readonly byId = new Map<string, string>();
  private readonly used = new Set<string>();

  constructor(private readonly prefix: string) {}

  has(id: string): boolean {
    return this.byId.has(id);
  }

  get(id: string): string | undefined {
    return this.byId.get(id);
  }

  /** `exact`: use the name as it is (it is already a valid key). */
  assign(id: string, name: string | undefined, exact = false): string {
    const existing = this.byId.get(id);
    if (existing) return existing;
    const base =
      exact && name
        ? name
        : slugKey(name ?? '', `${this.prefix}-${this.byId.size + 1}`);
    let key = base;
    for (let n = 2; this.used.has(key); n += 1) key = `${base}-${n}`;
    this.used.add(key);
    this.byId.set(id, key);
    return key;
  }
}

const modelOf = (agent: AgentNode): FileModel | undefined => {
  // agents saved before providers could be chosen have none: say nothing
  // rather than guess which built-in model was in use at the time
  if (!isProviderKind(agent.provider)) return undefined;
  try {
    const settings = resolveModelSettings(agent);
    return {
      provider: settings.provider,
      model: settings.model,
      ...(settings.parameters && Object.keys(settings.parameters).length
        ? { parameters: settings.parameters }
        : {}),
      ...(settings.baseUrl ? { baseUrl: settings.baseUrl } : {}),
    };
  } catch {
    return undefined;
  }
};

/**
 * Builds the experiment file for an Experiment loaded with its templates
 * (and, for sessions, its Interactions, Exchanges, messages and key presses).
 */
export function buildExperimentFile(
  experiment: ExperimentNode,
  options: ExportOptions = {},
  generator?: { name: string; version: string },
  now: Date = new Date(),
): ExperimentFile {
  const interviewerKeys = new Keys('interviewer');
  const evaluatorKeys = new Keys('evaluator');
  const criterionKeys = new Keys('criterion');
  const exchangeKeys = new Keys('exchange');
  const interactionKeys = new Keys('interaction');

  const interviewers: FileAgent[] = [];
  const evaluators: FileAgent[] = [];
  const criteria: FileCriterion[] = [];
  const exchanges: FileExchange[] = [];
  const interactions: FileInteraction[] = [];

  const agentEntry = (agent: AgentNode, key: string): FileAgent => {
    const model = modelOf(agent);
    return {
      key,
      id: agent.id,
      name: agent.name ?? '',
      prompt: agent.description ?? '',
      ...(model ? { model } : {}),
    };
  };

  const interviewerKey = (
    agent: AgentNode | null | undefined,
  ): string | null => {
    if (!agent?.id) return null;
    if (!interviewerKeys.has(agent.id)) {
      interviewers.push(
        agentEntry(agent, interviewerKeys.assign(agent.id, agent.name)),
      );
    }
    return interviewerKeys.get(agent.id) ?? null;
  };

  const criterionKey = (trigger: TriggerNode): string | null => {
    // a file holds only criteria that somebody can judge
    if (!trigger?.id || !trigger.evaluator?.id || !trigger.criteria?.trim()) {
      return null;
    }
    if (!criterionKeys.has(trigger.id)) {
      const evaluator = trigger.evaluator;
      if (!evaluatorKeys.has(evaluator.id)) {
        evaluators.push(
          agentEntry(
            evaluator,
            evaluatorKeys.assign(evaluator.id, evaluator.name),
          ),
        );
      }
      criteria.push({
        key: criterionKeys.assign(trigger.id, trigger.name),
        id: trigger.id,
        name: trigger.name ?? '',
        description: trigger.description ?? '',
        criterion: trigger.criteria,
        evaluator: evaluatorKeys.get(evaluator.id) as string,
      });
    }
    return criterionKeys.get(trigger.id) ?? null;
  };

  /** The file's view of an Exchange's settings (template or instance). */
  const exchangeSettings = (
    source: ExchangeSettings,
  ): Omit<FileExchange, 'key' | 'id'> => {
    const criteriaKeys = (source.triggers ?? [])
      .map(criterionKey)
      .filter((key): key is string => Boolean(key));
    return {
      name: source.name ?? '',
      description: source.description ?? '',
      cue: source.cue ?? '',
      prompt: source.instructions ?? '',
      inputType: inputTypeOf(source.inputType),
      interviewer: interviewerKey(source.assistant),
      triggers: {
        ...(source.softLimit ? { replies: source.softLimit } : {}),
        ...(source.timeLimit ? { seconds: source.timeLimit } : {}),
        ...(criteriaKeys.length ? { criteria: criteriaKeys } : {}),
      },
      ...(source.hardLimit ? { replyLimit: source.hardLimit } : {}),
      messageOnComplete: source.participantInstructionsOnComplete ?? '',
      messageOnReplyLimit: source.participantInstructionsOnHardComplete ?? '',
    };
  };

  const interactionSettings = (
    source: InteractionSettings,
  ): Omit<FileInteraction, 'key' | 'id' | 'exchanges'> => ({
    name: source.name ?? '',
    description: source.description ?? '',
    prompt: source.modelInstructions ?? '',
    participantInstructions: source.participantInstructions ?? '',
    participantInstructionsOnComplete:
      source.participantInstructionsOnComplete ?? '',
  });

  const exchangeKey = (template: ExchangeTemplateNode): string => {
    if (!exchangeKeys.has(template.id)) {
      const key = exchangeKeys.assign(template.id, template.name);
      exchanges.push({ key, id: template.id, ...exchangeSettings(template) });
    }
    return exchangeKeys.get(template.id) as string;
  };

  // ---- configuration: the Experiment's Interactions, in order
  const experimentInteractions: string[] = [];
  for (const link of byOrder(experiment.interactionTemplates ?? [])) {
    const template = link.interactionTemplate;
    if (!template?.id) continue;
    if (!interactionKeys.has(template.id)) {
      const key = interactionKeys.assign(template.id, template.name);
      interactions.push({
        key,
        id: template.id,
        ...interactionSettings(template),
        exchanges: byOrder(template.exchangeTemplates ?? [])
          .map((item) => item.exchangeTemplate)
          .filter((item): item is ExchangeTemplateNode => Boolean(item?.id))
          .map(exchangeKey),
      });
    }
    experimentInteractions.push(interactionKeys.get(template.id) as string);
  }

  const file: ExperimentFile = {
    format: EXPERIMENT_FILE_FORMAT,
    schemaVersion: EXPERIMENT_FILE_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    ...(generator ? { generator } : {}),
    experiment: {
      id: experiment.id,
      name: experiment.name ?? '',
      description: experiment.description ?? '',
      prompt: experiment.modelInstructions ?? '',
      interactions: experimentInteractions,
    },
    interviewers,
    evaluators,
    criteria,
    exchanges,
    interactions,
  };

  if (!options.sessions) {
    return file;
  }

  // ---- participants and their conversations
  const participantKeys = new Keys('participant');
  const participants: FileParticipant[] = [];
  const participantKey = (agent: AgentNode): string => {
    if (!participantKeys.has(agent.id)) {
      const code = `P${String(participants.length + 1).padStart(2, '0')}`;
      const key = options.pseudonymize
        ? participantKeys.assign(agent.id, code, true)
        : participantKeys.assign(agent.id, agent.name);
      participants.push({
        key,
        ...(options.pseudonymize ? {} : { id: agent.id }),
        kind: agent.type?.toLowerCase().startsWith('artificial')
          ? 'artificial'
          : 'human',
        name: options.pseudonymize ? code : agent.name ?? '',
        description: options.pseudonymize ? '' : agent.description ?? '',
        prompt: agent.modelInstructions ?? '',
      });
    }
    return participantKeys.get(agent.id) as string;
  };
  (experiment.participants ?? []).forEach(participantKey);

  // the template each instance came from, to record what was changed since
  const exchangeTemplates = new Map<string, ExchangeTemplateNode>();
  const interactionTemplates = new Map<string, InteractionTemplateNode>();
  for (const link of experiment.interactionTemplates ?? []) {
    const template = link.interactionTemplate;
    if (!template?.id) continue;
    interactionTemplates.set(template.id, template);
    for (const item of template.exchangeTemplates ?? []) {
      if (item.exchangeTemplate?.id)
        exchangeTemplates.set(item.exchangeTemplate.id, item.exchangeTemplate);
    }
  }
  const changes = <T extends object>(
    actual: T,
    expected: T | null,
  ): Partial<T> | undefined => {
    if (!expected) return undefined;
    const changed = Object.fromEntries(
      Object.entries(actual).filter(
        ([field, value]) =>
          JSON.stringify(value) !==
          JSON.stringify((expected as Record<string, unknown>)[field]),
      ),
    ) as Partial<T>;
    return Object.keys(changed).length ? changed : undefined;
  };

  const keystrokesOf = (message: MessageNode): FileKeystroke[] =>
    [...(message.keyPressEvents ?? [])]
      .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
      .map((event) => ({
        key: event.key ?? '',
        timestamp: event.timestamp ?? 0,
        timeOrigin: event.timeOrigin ?? null,
        createdAt: iso(event.createdAt),
      }));

  const sessionsByParticipant = new Map<string, FileSession>();
  for (const interaction of byOrder(experiment.interactions ?? [])) {
    const participant = interaction.participant;
    if (!participant?.id) continue;
    const key = participantKey(participant);
    let session = sessionsByParticipant.get(key);
    if (!session) {
      session = { participant: key, interactions: [] };
      sessionsByParticipant.set(key, session);
    }

    const interactionTemplate = interaction.template?.id
      ? interactionTemplates.get(interaction.template.id) ?? null
      : null;
    const interactionChanges = changes(
      interactionSettings(interaction),
      interactionTemplate ? interactionSettings(interactionTemplate) : null,
    );

    const sessionExchanges: FileSessionExchange[] = byOrder(
      interaction.exchanges ?? [],
    ).map((exchange) => {
      const template = exchange.template?.id
        ? exchangeTemplates.get(exchange.template.id) ?? null
        : null;
      const exchangeChanges = changes(
        exchangeSettings(exchange),
        template ? exchangeSettings(template) : null,
      );
      const messages: FileMessage[] = [...(exchange.messages ?? [])]
        .sort((a, b) =>
          (iso(a.createdAt) ?? '').localeCompare(iso(b.createdAt) ?? ''),
        )
        .map((message) => {
          const senderId =
            typeof message.sender === 'string'
              ? message.sender
              : message.sender?.id;
          return {
            id: message.id,
            role:
              senderId === participant.id
                ? ('participant' as const)
                : ('interviewer' as const),
            content: message.content ?? '',
            inputType: inputTypeOf(message.inputType),
            createdAt: iso(message.createdAt),
            ...(message.generation ? { generation: message.generation } : {}),
            ...(options.keystrokes
              ? { keystrokes: keystrokesOf(message) }
              : {}),
          };
        });
      return {
        id: exchange.id,
        exchange: template ? exchangeKeys.get(template.id) ?? null : null,
        order: exchange.order ?? 0,
        ...(exchangeChanges ? { changes: exchangeChanges } : {}),
        started: Boolean(exchange.started),
        completed: Boolean(exchange.completed),
        dismissed: Boolean(exchange.dismissed),
        startedAt: iso(exchange.startedAt),
        completedAt: iso(exchange.completedAt),
        dismissedAt: iso(exchange.dismissedAt),
        completedBy: exchange.completedBy ?? null,
        messages,
      };
    });

    const entry: FileSessionInteraction = {
      id: interaction.id,
      interaction: interactionTemplate
        ? interactionKeys.get(interactionTemplate.id) ?? null
        : null,
      order: interaction.order ?? 0,
      ...(interactionChanges ? { changes: interactionChanges } : {}),
      started: Boolean(interaction.started),
      completed: Boolean(interaction.completed),
      startedAt: iso(interaction.startedAt),
      completedAt: iso(interaction.completedAt),
      exchanges: sessionExchanges,
    };
    session.interactions.push(entry);
  }

  return {
    ...file,
    // agents first seen in a session (e.g. an Interviewer changed later)
    interviewers,
    evaluators,
    criteria,
    participants,
    sessions: [...sessionsByParticipant.values()],
  };
}
