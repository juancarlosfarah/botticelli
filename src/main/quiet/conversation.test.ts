// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { PromptLayer } from '../../shared/quiet/promptLayers';
import {
  ExchangeLike,
  MessageLike,
  chronological,
  countParticipantReplies,
  layersForExchange,
  prepareCriterionCall,
  prepareQuestionCall,
  toTranscript,
} from './conversation';

const interviewer = { id: 'a1', type: 'ArtificialAssistant' };
const participant = { id: 'p1', type: 'HumanParticipant' };

const exchange: ExchangeLike = {
  instructions: 'Exchange prompt',
  assistant: { description: 'Interviewer prompt' },
  interaction: {
    modelInstructions: 'Interaction prompt',
    participant: {
      modelInstructions: 'Participant prompt',
      description: 'internal note',
    },
    experiment: { modelInstructions: 'Experiment prompt' },
  },
};

const messages: MessageLike[] = [
  {
    id: 'm2',
    content: 'I felt a touch.',
    sender: participant,
    createdAt: '2024-06-21T10:00:05.000Z',
  },
  {
    id: 'm1',
    content: 'What did you feel?',
    sender: interviewer,
    createdAt: '2024-06-21T10:00:00.000Z',
  },
  {
    id: 'm3',
    content: 'Where?',
    sender: interviewer,
    createdAt: '2024-06-21T10:00:09.000Z',
  },
];

describe('layersForExchange', () => {
  it('maps each component to its prompt layer', () => {
    expect(layersForExchange(exchange)).toEqual({
      interviewer: 'Interviewer prompt',
      experiment: 'Experiment prompt',
      participant: 'Participant prompt',
      interaction: 'Interaction prompt',
      exchange: 'Exchange prompt',
    });
  });

  it("never uses the participant's internal description as a prompt", () => {
    const layers = layersForExchange(exchange);
    expect(Object.values(layers)).not.toContain('internal note');
  });

  it('tolerates missing relations', () => {
    expect(layersForExchange({ instructions: 'only this' })).toEqual({
      interviewer: undefined,
      experiment: undefined,
      participant: undefined,
      interaction: undefined,
      exchange: 'only this',
    });
    // as in a Simulation, whose participant has been deleted
    expect(
      layersForExchange({
        interaction: {
          modelInstructions: 'and this',
          experiment: null,
          participant: null,
        },
      }),
    ).toEqual({
      interviewer: undefined,
      experiment: undefined,
      participant: undefined,
      interaction: 'and this',
      exchange: undefined,
    });
  });
});

describe('prepareQuestionCall', () => {
  it('prepends the layers in QuIET order to the chronological history', () => {
    const call = prepareQuestionCall(exchange, messages);
    expect(call.messages).toEqual([
      { role: 'system', content: 'Interviewer prompt' },
      { role: 'system', content: 'Experiment prompt' },
      { role: 'system', content: 'Participant prompt' },
      { role: 'system', content: 'Interaction prompt' },
      { role: 'system', content: 'Exchange prompt' },
      { role: 'assistant', content: 'What did you feel?' },
      { role: 'user', content: 'I felt a touch.' },
      { role: 'assistant', content: 'Where?' },
    ]);
    expect(call.historyMessageIds).toEqual(['m1', 'm2', 'm3']);
  });

  it('records which layers were sent, skipping empty ones', () => {
    const call = prepareQuestionCall(
      {
        ...exchange,
        interaction: {
          ...exchange.interaction,
          experiment: { modelInstructions: '' },
          participant: null,
        },
      },
      [],
    );
    expect(call.layers.map((l) => l.layer)).toEqual([
      PromptLayer.Interviewer,
      PromptLayer.Interaction,
      PromptLayer.Exchange,
    ]);
  });
});

describe('chronological', () => {
  it('keeps the database order of messages with equal timestamps', () => {
    const tied: MessageLike[] = [
      {
        id: 'a',
        content: 'first',
        sender: participant,
        createdAt: '2024-06-21 10:00:00',
      },
      {
        id: 'b',
        content: 'second',
        sender: interviewer,
        createdAt: '2024-06-21 10:00:00',
      },
    ];
    expect(chronological(tied).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('puts messages first of which nobody knows the time', () => {
    const [reply] = messages;
    const undated = [
      reply,
      { ...reply, id: 'without a date', createdAt: null },
      { ...reply, id: 'unreadable', createdAt: 'yesterday' },
    ];
    expect(chronological(undated).map(({ id }) => id)).toEqual([
      'without a date',
      'unreadable',
      'm2',
    ]);
  });
});

describe('a message without a sender', () => {
  // an Exchange without an Interviewer opens with one
  const cue = { id: 'm0', content: 'Please describe it.', sender: null };
  const reply = { id: 'm1', content: 'It was cold.', sender: participant };

  it('is the cue, not a reply of the participant', () => {
    expect(countParticipantReplies([cue])).toBe(0);
    expect(countParticipantReplies([cue, reply])).toBe(1);
    expect(toTranscript([cue, reply])).toBe(
      'Assistant: Please describe it.\n\nParticipant: It was cold.\n\n',
    );
  });
});

describe('countParticipantReplies', () => {
  it('counts messages not sent by an assistant', () => {
    expect(countParticipantReplies(messages)).toBe(1);
    expect(
      countParticipantReplies([
        { id: 'm0', content: 'by hand', sender: { type: 'HumanAssistant' } },
      ]),
    ).toBe(0);
    expect(
      countParticipantReplies([
        ...messages,
        {
          id: 'm4',
          content: 'simulated',
          sender: { type: 'ArtificialParticipant' },
        },
      ]),
    ).toBe(2);
    // of the sender, only the id is known
    expect(
      countParticipantReplies([{ id: 'm5', content: 'yes', sender: 'p1' }]),
    ).toBe(1);
  });
});

describe('prepareCriterionCall', () => {
  it('keeps the layout used by the original evaluator', () => {
    const call = prepareCriterionCall(
      'Answer Yes or No.',
      'The participant gave a location.',
      exchange,
      messages,
    );
    expect(call).toEqual([
      { role: 'system', content: 'Answer Yes or No.' },
      { role: 'user', content: 'The participant gave a location.' },
      {
        role: 'user',
        content: "Assistant's Description: Interviewer prompt",
      },
      {
        role: 'user',
        content: 'Instructions: Interaction prompt Exchange prompt',
      },
      {
        role: 'user',
        content:
          'Conversation: Assistant: What did you feel?\n\nParticipant: I felt a touch.\n\nAssistant: Where?\n\n',
      },
    ]);
  });

  it('leaves empty what has not been filled in', () => {
    const call = prepareCriterionCall('Yes or No?', 'It is over.', {}, []);
    expect(call.map(({ content }) => content)).toEqual([
      'Yes or No?',
      'It is over.',
      "Assistant's Description: ",
      'Instructions:  ',
      'Conversation: ',
    ]);
  });
});
