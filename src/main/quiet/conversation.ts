// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ChatMessage,
  ComposedLayer,
  PromptLayers,
  composeMessages,
  orderedLayers,
} from '../../shared/quiet/promptLayers';
import isAssistant from '../utils/isAssistant';

/**
 * Minimal shapes of the entities used to assemble a call to the language
 * model. They mirror the TypeORM entities so that this module can be unit
 * tested without a database.
 */
export type SenderLike =
  | { id?: string; type?: string }
  | string
  | null
  | undefined;

export type MessageLike = {
  id?: string;
  content: string;
  sender: SenderLike;
  createdAt?: Date | string | null;
};

type PromptHolder = {
  description?: string | null;
  modelInstructions?: string | null;
} | null;

export type ExchangeLike = {
  instructions?: string | null;
  assistant?: PromptHolder | undefined;
  interaction?: {
    modelInstructions?: string | null;
    participant?: PromptHolder | undefined;
    experiment?: { modelInstructions?: string | null } | null;
  } | null;
};

const senderType = (sender: SenderLike): string | undefined =>
  sender && typeof sender === 'object' ? sender.type : undefined;

/** Only the cue of an Exchange without an Interviewer has no sender. */
export const isFromAssistant = (message: MessageLike): boolean =>
  !message.sender || isAssistant(senderType(message.sender) ?? '');

/**
 * The five QuIET prompt layers for a call made in the given Exchange:
 * Interviewer (the Exchange's assistant), Experiment, Participant,
 * Interaction and Exchange.
 */
export function layersForExchange(exchange: ExchangeLike): PromptLayers {
  return {
    interviewer: exchange.assistant?.description,
    experiment: exchange.interaction?.experiment?.modelInstructions,
    participant: exchange.interaction?.participant?.modelInstructions,
    interaction: exchange.interaction?.modelInstructions,
    exchange: exchange.instructions,
  };
}

const time = (value: MessageLike['createdAt']): number => {
  if (!value) return 0;
  const millis = new Date(value).getTime();
  return Number.isNaN(millis) ? 0 : millis;
};

/**
 * Orders messages by creation time. The sort is stable, so messages created
 * within the same timestamp keep the order in which the database returned
 * them (insertion order), as in the version of the app used in the study.
 */
export function chronological<T extends MessageLike>(messages: T[]): T[] {
  return [...messages].sort((a, b) => time(a.createdAt) - time(b.createdAt));
}

/** The conversation history of an Exchange in the chat format of LLM APIs. */
export function toChatHistory(messages: MessageLike[]): ChatMessage[] {
  return messages.map((message) => ({
    role: isFromAssistant(message) ? 'assistant' : 'user',
    content: message.content,
  }));
}

/** Number of replies the participant has sent in an Exchange. */
export function countParticipantReplies(messages: MessageLike[]): number {
  return messages.filter((message) => !isFromAssistant(message)).length;
}

export type PreparedCall = {
  /** Messages sent to the language model: system layers, then history. */
  messages: ChatMessage[];
  /** The configured layers, in order, as recorded with the response. */
  layers: ComposedLayer[];
  /** Ids of the messages that made up the history, in order. */
  historyMessageIds: string[];
};

/** Assembles the call that generates the next Question of an Exchange. */
export function prepareQuestionCall(
  exchange: ExchangeLike,
  messages: MessageLike[],
): PreparedCall {
  const ordered = chronological(messages);
  const layers = layersForExchange(exchange);
  return {
    messages: composeMessages(layers, toChatHistory(ordered)),
    layers: orderedLayers(layers),
    historyMessageIds: ordered
      .map((message) => message.id)
      .filter((id): id is string => typeof id === 'string'),
  };
}

/** Plain-text transcript used when asking an Evaluator about a criterion. */
export function toTranscript(messages: MessageLike[]): string {
  return chronological(messages)
    .map(
      (message) =>
        `${isFromAssistant(message) ? 'Assistant' : 'Participant'}: ${
          message.content
        }\n\n`,
    )
    .join('');
}

/**
 * Messages sent to an Evaluator agent to judge a natural-language criterion.
 * The layout is the one used since the first version of the app: the
 * Evaluator's own prompt, the criterion, the Interviewer's prompt, the
 * Interaction and Exchange instructions, and the transcript.
 */
export function prepareCriterionCall(
  evaluatorPrompt: string,
  criterion: string,
  exchange: ExchangeLike,
  messages: MessageLike[],
): ChatMessage[] {
  const interactionInstructions = exchange.interaction?.modelInstructions || '';
  const exchangeInstructions = exchange.instructions || '';
  return [
    { role: 'system', content: evaluatorPrompt },
    { role: 'user', content: criterion },
    {
      role: 'user',
      content: `Assistant's Description: ${
        exchange.assistant?.description || ''
      }`,
    },
    {
      role: 'user',
      content: `Instructions: ${interactionInstructions} ${exchangeInstructions}`,
    },
    { role: 'user', content: `Conversation: ${toTranscript(messages)}` },
  ];
}
