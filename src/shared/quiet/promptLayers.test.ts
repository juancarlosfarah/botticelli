// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import {
  ChatMessage,
  PROMPT_LAYER_ORDER,
  PromptLayer,
  composeMessages,
  orderedLayers,
} from './promptLayers';

const history: ChatMessage[] = [
  { role: 'assistant', content: 'How would you describe the task?' },
  { role: 'user', content: 'It felt strange.' },
];

describe('PROMPT_LAYER_ORDER', () => {
  it('follows the order of the QuIET model, from general to specific', () => {
    expect(PROMPT_LAYER_ORDER).toEqual([
      PromptLayer.Interviewer,
      PromptLayer.Experiment,
      PromptLayer.Participant,
      PromptLayer.Interaction,
      PromptLayer.Exchange,
    ]);
  });

  it('cannot be mutated', () => {
    expect(Object.isFrozen(PROMPT_LAYER_ORDER)).toBe(true);
  });
});

describe('composeMessages', () => {
  it('prepends all five layers in the fixed order, whatever order they are given in', () => {
    const messages = composeMessages(
      {
        exchange: 'E',
        interaction: 'I',
        participant: 'P',
        experiment: 'X',
        interviewer: 'V',
      },
      history,
    );
    expect(messages).toEqual([
      { role: 'system', content: 'V' },
      { role: 'system', content: 'X' },
      { role: 'system', content: 'P' },
      { role: 'system', content: 'I' },
      { role: 'system', content: 'E' },
      ...history,
    ]);
  });

  it('skips omitted, empty and blank layers and keeps the order of the rest', () => {
    // the case study configured only the Interviewer, Interaction and Exchange prompts
    const messages = composeMessages(
      {
        interviewer: 'V',
        experiment: '',
        participant: '   \n',
        interaction: 'I',
        exchange: 'E',
      },
      history,
    );
    expect(messages.map((m) => m.content)).toEqual([
      'V',
      'I',
      'E',
      ...history.map((m) => m.content),
    ]);
  });

  it('treats null and undefined layers as omitted', () => {
    const messages = composeMessages(
      { interviewer: null, experiment: undefined, exchange: 'E' },
      [],
    );
    expect(messages).toEqual([{ role: 'system', content: 'E' }]);
  });

  it('returns only the history when no layer is configured', () => {
    expect(composeMessages({}, history)).toEqual(history);
  });

  it('passes the text of each layer on verbatim', () => {
    const text = '  Do not introduce the keywords "presence" or "robot".\n';
    expect(composeMessages({ interaction: text }, [])[0].content).toBe(text);
  });

  it('does not modify the history it is given', () => {
    const copy = structuredClone(history);
    composeMessages({ interviewer: 'V' }, history);
    expect(history).toEqual(copy);
  });
});

describe('orderedLayers', () => {
  it('labels each configured layer so that the prompt can be recorded', () => {
    expect(orderedLayers({ exchange: 'E', interviewer: 'V' })).toEqual([
      { layer: PromptLayer.Interviewer, content: 'V' },
      { layer: PromptLayer.Exchange, content: 'E' },
    ]);
  });
});
