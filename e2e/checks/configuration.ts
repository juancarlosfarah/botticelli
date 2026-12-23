// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

import type { Database } from '../app/database';

/**
 * Everything that is configured in an Experiment, read from an experiment
 * file and from the app's database into the same shape, without any of the
 * app's code. Whatever is shared, such as an Interviewer, appears wherever
 * it is used; keys and ids, which differ from one copy to the next, do not.
 */
type Texts<Name extends string> = Record<Name, string>;

type AgentConfiguration = Texts<'name' | 'prompt'> & {
  /** Null for an agent without a model of its own. */
  model: {
    provider: string;
    model: string;
    parameters: Record<string, number>;
    baseUrl: string | null;
  } | null;
};

type ExchangeConfiguration = Texts<
  | 'name'
  | 'description'
  | 'cue'
  | 'prompt'
  | 'inputType'
  | 'messageOnComplete'
  | 'messageOnReplyLimit'
> &
  Record<'replies' | 'seconds' | 'replyLimit', number> & {
    interviewer: AgentConfiguration | null;
    /** Their order means nothing. */
    criteria: (Texts<'name' | 'description' | 'criterion'> & {
      evaluator: AgentConfiguration;
    })[];
  };

export type Configuration = Texts<'name' | 'description' | 'prompt'> & {
  interactions: (Texts<
    | 'name'
    | 'description'
    | 'prompt'
    | 'participantInstructions'
    | 'participantInstructionsOnComplete'
  > & { exchanges: ExchangeConfiguration[] })[];
};

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name);

type Item = Record<string, unknown> & { key: string };

/** What an experiment file says. Texts that are left out are empty. */
export function configurationInFile(file: string): Configuration {
  const content = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<
    string,
    unknown
  >;
  const text = (item: Record<string, unknown>, field: string): string =>
    (item[field] as string | undefined) ?? '';
  const find = (list: string, key: unknown): Item => {
    const item = (content[list] as Item[]).find((one) => one.key === key);
    if (!item) throw new Error(`no "${key}" in "${list}"`);
    return item;
  };
  const agent = (list: string, key: unknown): AgentConfiguration => {
    const item = find(list, key);
    const model = item.model as AgentConfiguration['model'] | undefined;
    return {
      name: text(item, 'name'),
      prompt: text(item, 'prompt'),
      model: model
        ? {
            provider: model.provider,
            model: model.model,
            parameters: model.parameters ?? {},
            baseUrl: model.baseUrl ?? null,
          }
        : null,
    };
  };
  const experiment = content.experiment as Record<string, unknown>;
  return {
    name: text(experiment, 'name'),
    description: text(experiment, 'description'),
    prompt: text(experiment, 'prompt'),
    interactions: ((experiment.interactions as string[]) ?? []).map((key) => {
      const interaction = find('interactions', key);
      return {
        name: text(interaction, 'name'),
        description: text(interaction, 'description'),
        prompt: text(interaction, 'prompt'),
        participantInstructions: text(interaction, 'participantInstructions'),
        participantInstructionsOnComplete: text(
          interaction,
          'participantInstructionsOnComplete',
        ),
        exchanges: ((interaction.exchanges as string[]) ?? []).map(
          (exchangeKey) => {
            const exchange = find('exchanges', exchangeKey);
            const triggers = (exchange.triggers ?? {}) as {
              replies?: number;
              seconds?: number;
              criteria?: string[];
            };
            return {
              name: text(exchange, 'name'),
              description: text(exchange, 'description'),
              cue: text(exchange, 'cue'),
              prompt: text(exchange, 'prompt'),
              inputType: text(exchange, 'inputType') || 'text',
              messageOnComplete: text(exchange, 'messageOnComplete'),
              messageOnReplyLimit: text(exchange, 'messageOnReplyLimit'),
              replies: triggers.replies ?? 0,
              seconds: triggers.seconds ?? 0,
              replyLimit: (exchange.replyLimit as number) ?? 0,
              interviewer: exchange.interviewer
                ? agent('interviewers', exchange.interviewer)
                : null,
              criteria: (triggers.criteria ?? [])
                .map((criterionKey) => {
                  const criterion = find('criteria', criterionKey);
                  return {
                    name: text(criterion, 'name'),
                    description: text(criterion, 'description'),
                    criterion: text(criterion, 'criterion'),
                    evaluator: agent('evaluators', criterion.evaluator),
                  };
                })
                .sort(byName),
            };
          },
        ),
      };
    }),
  };
}

type AgentRow = {
  id: string;
  name: string;
  description: string;
  provider: string | null;
  model: string;
  parameters: string | null;
  baseUrl: string | null;
};

/** What the app has stored about an Experiment. */
export async function configurationInDatabase(
  database: Database,
  id: string,
): Promise<Configuration> {
  const agent = async (agentId: unknown): Promise<AgentConfiguration> => {
    const [row] = await database.all<AgentRow>(
      'SELECT * FROM agent WHERE id = ?',
      agentId,
    );
    return {
      name: row.name,
      prompt: row.description,
      model: row.provider
        ? {
            provider: row.provider,
            model: row.model,
            parameters: JSON.parse(row.parameters ?? '{}') ?? {},
            baseUrl: row.baseUrl,
          }
        : null,
    };
  };
  const exchange = async (
    row: Record<string, string> & Record<`${string}Limit`, number>,
  ): Promise<ExchangeConfiguration> => {
    const criteria = await database.all<Record<string, string>>(
      `SELECT trigger.* FROM trigger
         JOIN exchange_template_triggers_trigger AS link
           ON link.triggerId = trigger.id
        WHERE link.exchangeTemplateId = ?`,
      row.id,
    );
    return {
      name: row.name,
      description: row.description,
      cue: row.cue,
      prompt: row.instructions,
      inputType: row.inputType,
      messageOnComplete: row.participantInstructionsOnComplete,
      messageOnReplyLimit: row.participantInstructionsOnHardComplete,
      replies: row.softLimit,
      seconds: row.timeLimit,
      replyLimit: row.hardLimit,
      interviewer: row.assistantId ? await agent(row.assistantId) : null,
      criteria: (
        await Promise.all(
          criteria.map(async (trigger) => ({
            name: trigger.name,
            description: trigger.description,
            criterion: trigger.criteria,
            evaluator: await agent(trigger.evaluatorId),
          })),
        )
      ).sort(byName),
    };
  };

  const [experiment] = await database.all<Record<string, string>>(
    'SELECT * FROM experiment WHERE id = ?',
    id,
  );
  const interactions = await database.all<Record<string, string>>(
    `SELECT interaction_template.* FROM interaction_template
       JOIN experiment_interaction_template AS link
         ON link.interactionTemplateId = interaction_template.id
      WHERE link.experimentId = ? ORDER BY link."order"`,
    id,
  );
  return {
    name: experiment.name,
    description: experiment.description,
    prompt: experiment.modelInstructions,
    interactions: await Promise.all(
      interactions.map(async (row) => ({
        name: row.name,
        description: row.description,
        prompt: row.modelInstructions,
        participantInstructions: row.participantInstructions,
        participantInstructionsOnComplete:
          row.participantInstructionsOnComplete,
        exchanges: await Promise.all(
          (
            await database.all<Parameters<typeof exchange>[0]>(
              `SELECT exchange_template.* FROM exchange_template
                 JOIN interaction_template_exchange_template AS link
                   ON link.exchangeTemplateId = exchange_template.id
                WHERE link.interactionTemplateId = ? ORDER BY link."order"`,
              row.id,
            )
          ).map(exchange),
        ),
      })),
    ),
  };
}
