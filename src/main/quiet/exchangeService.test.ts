// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InputType from '../../shared/enums/InputType';
import { PromptLayer } from '../../shared/quiet/promptLayers';
import { TriggerKind } from '../../shared/quiet/triggers';
import type { Exchange } from '../entity/Exchange';
import type { Message } from '../entity/Message';
import type { Complete, CompletionOutcome } from '../llm/complete';
import {
  firedCountOrTime,
  generateQuestion,
  respondToParticipant,
} from './exchangeService';

// an in-memory stand-in for the database
const db = vi.hoisted(() => ({
  updates: [] as { criteria: unknown; values: Record<string, unknown> }[],
  saved: [] as Record<string, unknown>[],
  isLosing: false,
}));

vi.mock('../data-source', () => ({
  AppDataSource: {
    getRepository: (): Record<string, unknown> => ({
      update: async (
        criteria: unknown,
        values: Record<string, unknown>,
      ): Promise<{ affected: number }> => {
        db.updates.push({ criteria, values });
        return { affected: 1 };
      },
      save: async (
        entity: Record<string, unknown>,
      ): Promise<Record<string, unknown>> => {
        const saved = { ...entity, id: `saved-${db.saved.length + 1}` };
        if (!db.isLosing) db.saved.push(saved);
        return saved;
      },
      findOneBy: async ({
        id,
      }: {
        id: string;
      }): Promise<Record<string, unknown> | null> =>
        db.saved.find((entity) => entity.id === id) ?? null,
    }),
  },
}));

vi.mock('electron-log/main', () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const interviewer = {
  id: 'a1',
  type: 'ArtificialAssistant',
  description: 'Interviewer prompt',
};
const evaluator = {
  id: 'ev1',
  type: 'ArtificialEvaluator',
  description: 'Evaluator prompt',
};
const participant = { id: 'p1', type: 'HumanParticipant' };

const makeExchange = (overrides: Record<string, unknown> = {}): Exchange =>
  ({
    id: 'e1',
    completed: false,
    softLimit: 0,
    hardLimit: 0,
    timeLimit: 0,
    inputType: InputType.Text,
    startedAt: new Date('2024-06-21T10:00:00.000Z'),
    instructions: 'Exchange prompt',
    assistant: interviewer,
    triggers: [],
    interaction: {
      modelInstructions: 'Interaction prompt',
      experiment: { modelInstructions: '' },
      participant: { modelInstructions: '' },
    },
    ...overrides,
  }) as unknown as Exchange;

const message = (
  id: string,
  sender: Record<string, unknown>,
  seconds: number,
): Message =>
  ({
    id,
    content: `message ${id}`,
    sender,
    createdAt: new Date(Date.UTC(2024, 5, 21, 10, 0, seconds)),
  }) as unknown as Message;

/** A conversation with the given number of participant replies. */
const conversation = (replies: number): Message[] => {
  const messages = [message('q0', interviewer, 0)];
  for (let i = 1; i <= replies; i += 1) {
    messages.push(message(`r${i}`, participant, i * 10));
    if (i < replies) {
      messages.push(message(`q${i}`, interviewer, i * 10 + 5));
    }
  }
  return messages;
};

const outcome = (content: string): CompletionOutcome => ({
  content,
  provider: 'test',
  model: 'test-model',
  parameters: { temperature: 1 },
});

/** A fake model: the Interviewer asks a question, Evaluators answer `verdict`. */
const fakeComplete = (verdict = 'No'): Complete & { mock: unknown } =>
  vi.fn(async (agent: { type?: string }) =>
    agent.type === 'ArtificialEvaluator'
      ? outcome(verdict)
      : outcome('Could you tell me more?'),
  ) as unknown as Complete & { mock: unknown };

const calls = (complete: unknown): { type?: string }[] =>
  (complete as ReturnType<typeof vi.fn>).mock.calls.map(
    ([agent]) => agent as { type?: string },
  );

beforeEach(() => {
  db.updates.length = 0;
  db.saved.length = 0;
  db.isLosing = false;
});

describe('firedCountOrTime', () => {
  it('fires on the configured number of participant replies (case study: 6, 4, 1)', () => {
    for (const threshold of [6, 4, 1]) {
      const exchange = makeExchange({ softLimit: threshold });
      expect(firedCountOrTime(exchange, conversation(threshold - 1))).toBe(
        null,
      );
      expect(firedCountOrTime(exchange, conversation(threshold))).toBe(
        TriggerKind.Replies,
      );
      // participants could continue past the Trigger
      expect(firedCountOrTime(exchange, conversation(threshold + 2))).toBe(
        TriggerKind.Replies,
      );
    }
  });

  it('treats a rating item (scale input) as a single-response Exchange', () => {
    const exchange = makeExchange({ inputType: InputType.Scale });
    expect(firedCountOrTime(exchange, conversation(0))).toBe(null);
    expect(firedCountOrTime(exchange, conversation(1))).toBe(
      TriggerKind.Replies,
    );
  });

  it('fires once the elapsed-time condition falls due', () => {
    const exchange = makeExchange({ timeLimit: 120 });
    const before = new Date('2024-06-21T10:01:59.000Z');
    const after = new Date('2024-06-21T10:02:00.000Z');
    expect(firedCountOrTime(exchange, conversation(1), before)).toBe(null);
    expect(firedCountOrTime(exchange, conversation(1), after)).toBe(
      TriggerKind.Time,
    );
  });

  it('fires with the last reply that the limit allows, whatever the Trigger says', () => {
    for (const softLimit of [0, 5]) {
      const exchange = makeExchange({ softLimit, hardLimit: 2 });
      expect(firedCountOrTime(exchange, conversation(1))).toBe(null);
      expect(firedCountOrTime(exchange, conversation(2))).toBe(
        TriggerKind.Replies,
      );
    }
  });

  it('never fires when every condition is off', () => {
    const exchange = makeExchange();
    const later = new Date('2030-01-01T00:00:00.000Z');
    expect(firedCountOrTime(exchange, conversation(50), later)).toBe(null);
  });
});

describe('generateQuestion', () => {
  it('prepends the configured layers in order and records what was sent', async () => {
    const exchange = makeExchange({
      interaction: {
        modelInstructions: 'Interaction prompt',
        experiment: { modelInstructions: 'Experiment prompt' },
        participant: { modelInstructions: '' },
      },
    });
    const complete = fakeComplete();
    const history = conversation(1);

    const question = await generateQuestion(exchange, history, complete);

    const [, sent] = (complete as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(sent.slice(0, 4)).toEqual([
      { role: 'system', content: 'Interviewer prompt' },
      { role: 'system', content: 'Experiment prompt' },
      { role: 'system', content: 'Interaction prompt' },
      { role: 'system', content: 'Exchange prompt' },
    ]);
    expect(sent.slice(4)).toEqual([
      { role: 'assistant', content: 'message q0' },
      { role: 'user', content: 'message r1' },
    ]);

    expect(question.content).toBe('Could you tell me more?');
    const generation = question.generation;
    expect(generation?.model).toBe('test-model');
    expect(generation?.parameters).toEqual({ temperature: 1 });
    expect(generation?.layers.map(({ layer }) => layer)).toEqual([
      PromptLayer.Interviewer,
      PromptLayer.Experiment,
      PromptLayer.Interaction,
      PromptLayer.Exchange,
    ]);
    expect(generation?.historyMessageIds).toEqual(['q0', 'r1']);
    expect(Date.parse(generation?.requestedAt ?? '')).not.toBeNaN();
    expect(JSON.stringify(generation)).not.toMatch(/key|token|secret/i);
  });

  it('hands out no Question that is not in the database', async () => {
    db.isLosing = true;
    await expect(
      generateQuestion(makeExchange(), conversation(1), fakeComplete()),
    ).rejects.toThrow('message saved-1 was saved but could not be read back');
  });
});

describe('respondToParticipant', () => {
  it('completes the Exchange when the reply count is reached, and still asks a Question', async () => {
    const exchange = makeExchange({ softLimit: 4 });
    const complete = fakeComplete();

    const question = await respondToParticipant(
      exchange,
      conversation(4),
      complete,
    );

    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].criteria).toEqual({ id: 'e1', completed: false });
    expect(db.updates[0].values).toMatchObject({
      completed: true,
      completedBy: TriggerKind.Replies,
    });
    expect(question?.content).toBe('Could you tell me more?');
    expect(calls(complete).map(({ type }) => type)).toEqual([
      'ArtificialAssistant',
    ]);
  });

  it('does not complete the Exchange before the reply count is reached', async () => {
    const exchange = makeExchange({ softLimit: 4 });
    await respondToParticipant(exchange, conversation(3), fakeComplete());
    expect(db.updates).toHaveLength(0);
    expect(exchange.completed).toBe(false);
  });

  it('completes the Exchange when an Evaluator judges the criterion met', async () => {
    const exchange = makeExchange({
      triggers: [
        { id: 't1', criteria: 'The participant named a location.', evaluator },
      ],
    });
    const complete = fakeComplete('Yes.');

    await respondToParticipant(exchange, conversation(1), complete);

    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].values).toMatchObject({
      completedBy: TriggerKind.Criterion,
    });
    // evaluator first, then the Interviewer; no second check once completed
    expect(calls(complete).map(({ type }) => type)).toEqual([
      'ArtificialEvaluator',
      'ArtificialAssistant',
    ]);
  });

  it('checks the criterion again once the new Question is asked', async () => {
    const exchange = makeExchange({
      triggers: [{ id: 't1', criteria: 'Criterion', evaluator }],
    });
    const verdicts = ['No', 'Yes'];
    const complete = vi.fn(async (agent: { type?: string }) =>
      agent.type === 'ArtificialEvaluator'
        ? outcome(verdicts.shift() ?? 'No')
        : outcome('Anything else?'),
    ) as unknown as Complete;

    await respondToParticipant(exchange, conversation(1), complete);

    expect(calls(complete).map(({ type }) => type)).toEqual([
      'ArtificialEvaluator',
      'ArtificialAssistant',
      'ArtificialEvaluator',
    ]);
    // what the Evaluator reads, before and after
    const { calls: asked } = vi.mocked(complete).mock;
    const before =
      'Conversation: Assistant: message q0\n\nParticipant: message r1\n\n';
    expect(asked[0][1].at(-1)?.content).toBe(before);
    expect(asked[2][1].at(-1)?.content).toBe(
      `${before}Assistant: Anything else?\n\n`,
    );
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].values).toMatchObject({
      completedBy: TriggerKind.Criterion,
    });
  });

  it('asks the next Question even if an Evaluator fails', async () => {
    const exchange = makeExchange({
      triggers: [
        { id: 't1', criteria: 'First criterion', evaluator },
        { id: 't2', criteria: 'Second criterion', evaluator },
      ],
    });
    const verdicts = [null, 'No', null, 'Yes'];
    const complete = vi.fn(async (agent: { type?: string }) => {
      if (agent.type !== 'ArtificialEvaluator') {
        return outcome('Anything else?');
      }
      const verdict = verdicts.shift();
      if (!verdict) {
        throw new Error('The server is overloaded.');
      }
      return outcome(verdict);
    }) as unknown as Complete;

    const question = await respondToParticipant(
      exchange,
      conversation(1),
      complete,
    );

    expect(question?.content).toBe('Anything else?');
    // the other criterion is judged all the same
    expect(verdicts).toEqual([]);
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].values).toMatchObject({
      completedBy: TriggerKind.Criterion,
    });
  });

  it('asks no second Question if only what follows the first one failed', async () => {
    const exchange = makeExchange({
      triggers: [{ id: 't1', criteria: 'Criterion', evaluator }],
    });
    const asked = Object.assign(message('q1', interviewer, 15), {
      generation: { historyMessageIds: ['q0', 'r1'] },
    });
    const complete = fakeComplete('No');

    const question = await respondToParticipant(
      exchange,
      [...conversation(1), asked],
      complete,
    );

    expect(question).toBe(asked);
    expect(db.saved).toEqual([]);
    expect(calls(complete).map(({ type }) => type)).toEqual([
      'ArtificialEvaluator',
      'ArtificialEvaluator',
    ]);
    // the Evaluator reads it once
    for (const [, messages] of vi.mocked(complete).mock.calls) {
      expect(messages.at(-1)?.content).toBe(
        'Conversation: Assistant: message q0\n\nParticipant: message r1\n\n' +
          'Assistant: message q1\n\n',
      );
    }
  });

  it('goes on without criteria, or if nobody can judge them', async () => {
    const nobody = { id: 't1', criteria: 'It is over.' };
    for (const triggers of [
      [],
      [nobody],
      // of the evaluator, only the id is known
      [{ ...nobody, evaluator: 'ev1' }],
    ]) {
      const complete = fakeComplete('Yes');
      const exchange = makeExchange({ triggers });
      const question = await respondToParticipant(
        exchange,
        conversation(1),
        complete,
      );
      expect(question?.content).toBe('Could you tell me more?');
      expect(calls(complete).map(({ type }) => type)).toEqual([
        'ArtificialAssistant',
      ]);
      expect(exchange.completed).toBe(false);
    }
  });

  it('asks no model in an Exchange without an Interviewer', async () => {
    const exchange = makeExchange({ assistant: null, softLimit: 1 });
    const complete = fakeComplete();

    const question = await respondToParticipant(
      exchange,
      conversation(1),
      complete,
    );

    expect(question).toBe(null);
    expect(calls(complete)).toEqual([]);
    expect(exchange.completed).toBe(true);
  });

  it('leaves a completed Exchange alone but keeps the conversation going', async () => {
    const exchange = makeExchange({
      completed: true,
      softLimit: 1,
      triggers: [{ id: 't1', criteria: 'Criterion', evaluator }],
    });
    const complete = fakeComplete('Yes');

    const question = await respondToParticipant(
      exchange,
      conversation(5),
      complete,
    );

    expect(db.updates).toHaveLength(0);
    expect(question?.content).toBe('Could you tell me more?');
    expect(calls(complete).map(({ type }) => type)).toEqual([
      'ArtificialAssistant',
    ]);
  });
});
