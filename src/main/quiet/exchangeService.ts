// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';

import InputType from '../../shared/enums/InputType';
import {
  TriggerKind,
  evaluateCountAndTime,
  parseCriterionVerdict,
  reachedHardLimit,
} from '../../shared/quiet/triggers';
import { reasonOf } from '../../shared/redact';
import { AppDataSource } from '../data-source';
import { Exchange } from '../entity/Exchange';
import { Message } from '../entity/Message';
import { Complete } from '../llm/complete';
import {
  chronological,
  countParticipantReplies,
  isFromAssistant,
  prepareCriterionCall,
  prepareQuestionCall,
} from './conversation';

/** Loads an Exchange with everything needed to compose prompts and check Triggers. */
export async function loadExchange(id: string): Promise<Exchange | null> {
  return AppDataSource.getRepository(Exchange).findOne({
    where: { id },
    relations: {
      assistant: true,
      triggers: { evaluator: true },
      interaction: { experiment: true, participant: true },
    },
    loadEagerRelations: false,
  });
}

/** Loads the messages of an Exchange, with their senders. */
export async function loadMessages(exchangeId: string): Promise<Message[]> {
  return AppDataSource.getRepository(Message).find({
    where: { exchange: { id: exchangeId } },
    relations: { sender: true },
  });
}

/**
 * Marks an Exchange as completed by the given Trigger condition. Only the
 * first completion is recorded, so concurrent checks cannot overwrite it.
 */
export async function completeExchange(
  exchange: Exchange,
  kind: TriggerKind,
): Promise<void> {
  log.debug(`completing exchange ${exchange.id} (${kind})`);
  await AppDataSource.getRepository(Exchange).update(
    { id: exchange.id, completed: false },
    { completed: true, completedAt: new Date(), completedBy: kind },
  );
  exchange.completed = true;
}

/**
 * Checks the reply-count and elapsed-time conditions of the Exchange's
 * Trigger, and its reply limit.
 */
export function firedCountOrTime(
  exchange: Exchange,
  messages: Message[],
  now: Date = new Date(),
): TriggerKind.Replies | TriggerKind.Time | null {
  // a rating item (Scale input) takes a single reply unless a count is set,
  // as in the version of the app used in the case study
  const afterReplies =
    exchange.softLimit || (exchange.inputType === InputType.Scale ? 1 : 0);
  const participantReplies = countParticipantReplies(messages);
  // whatever the Trigger says, nothing can follow the last reply allowed
  if (reachedHardLimit(exchange.hardLimit, participantReplies)) {
    return TriggerKind.Replies;
  }
  return evaluateCountAndTime(
    { afterReplies, afterSeconds: exchange.timeLimit },
    { participantReplies, startedAt: exchange.startedAt, now },
  );
}

/**
 * Asks the Evaluator of each criterion Trigger whether its natural-language
 * criterion has been met. Returns true as soon as one is met. An Evaluator
 * that fails has not said yes: the interview goes on, and it is asked again
 * after the next reply.
 */
export async function criterionMet(
  exchange: Exchange,
  messages: Message[],
  complete: Complete,
): Promise<boolean> {
  for (const trigger of exchange.triggers) {
    const evaluator = trigger.evaluator;
    if (!evaluator || typeof evaluator === 'string') {
      log.warn(`trigger ${trigger.id} has no evaluator`);
      continue;
    }
    try {
      const { content } = await complete(
        evaluator,
        prepareCriterionCall(
          evaluator.description,
          trigger.criteria,
          exchange,
          messages,
        ),
      );
      const met = parseCriterionVerdict(content);
      // the verdict's text can quote the participant: log the outcome only
      log.debug(`trigger ${trigger.id}: criterion ${met ? '' : 'not '}met`);
      if (met) {
        return true;
      }
    } catch (error) {
      log.error(
        `trigger ${trigger.id}: the evaluator failed: ${reasonOf(error)}`,
      );
    }
  }
  return false;
}

/**
 * Generates the next Question of an Exchange with the Exchange's Interviewer,
 * prepending the configured QuIET prompt layers, and stores it together with
 * a record of what was sent.
 */
export async function generateQuestion(
  exchange: Exchange,
  messages: Message[],
  complete: Complete,
): Promise<Message> {
  const assistant = exchange.assistant;
  const call = prepareQuestionCall(exchange, messages);

  const requestedAt = new Date();
  const outcome = await complete(assistant, call.messages);
  const respondedAt = new Date();

  const response = new Message();
  response.content = outcome.content;
  response.exchange = exchange.id;
  response.sender = assistant;
  // explicit timestamps keep millisecond precision (database defaults are per second)
  response.createdAt = respondedAt;
  response.generation = {
    provider: outcome.provider,
    model: outcome.model,
    ...(outcome.responseModel ? { responseModel: outcome.responseModel } : {}),
    parameters: outcome.parameters,
    ...(outcome.baseUrl ? { baseUrl: outcome.baseUrl } : {}),
    layers: call.layers,
    historyMessageIds: call.historyMessageIds,
    ...(outcome.notes?.length ? { notes: outcome.notes } : {}),
    requestedAt: requestedAt.toISOString(),
    respondedAt: respondedAt.toISOString(),
  };

  const repository = AppDataSource.getRepository(Message);
  const { id } = await repository.save(response);
  const saved = await repository.findOneBy({ id });
  if (!saved) {
    throw new Error(`message ${id} was saved but could not be read back`);
  }
  return saved;
}

/** The Question that the last reply has been answered with already, if any. */
function answerOf(messages: Message[]): Message | undefined {
  const reply = chronological(messages)
    .filter((message) => !isFromAssistant(message))
    .pop();
  return messages.find(
    ({ generation }) =>
      reply && generation?.historyMessageIds.includes(reply.id),
  );
}

/**
 * One conversational turn after a participant reply: check the Exchange's
 * Trigger, generate the next Question (always, so that participants can keep
 * answering after the Trigger fired), then check criterion Triggers again
 * with the new Question, as the original evaluator did. In an Exchange
 * without an Interviewer nobody asks, and there is no Question. If this is
 * tried again because only what follows the Question has failed, there is no
 * second one.
 */
export async function respondToParticipant(
  exchange: Exchange,
  messages: Message[],
  complete: Complete,
): Promise<Message | null> {
  if (!exchange.completed) {
    const fired = firedCountOrTime(exchange, messages);
    if (fired) {
      await completeExchange(exchange, fired);
    } else if (await criterionMet(exchange, messages, complete)) {
      await completeExchange(exchange, TriggerKind.Criterion);
    }
  }

  if (!exchange.assistant) {
    return null;
  }
  const asked = answerOf(messages);
  const question =
    asked ?? (await generateQuestion(exchange, messages, complete));

  if (
    !exchange.completed &&
    (await criterionMet(
      exchange,
      asked ? messages : [...messages, question],
      complete,
    ))
  ) {
    await completeExchange(exchange, TriggerKind.Criterion);
  }

  return question;
}
