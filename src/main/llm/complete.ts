import OpenAi from 'openai';

import { ChatMessage } from '../../shared/quiet/promptLayers';
import { OPENAI_API_KEY, OPENAI_MODEL, OPENAI_ORG_ID } from '../config/env';

export type CompletionOutcome = {
  content: string;
  provider: string;
  model: string;
  responseModel?: string;
  parameters: Record<string, number | string | boolean | null>;
  baseUrl?: string;
};

/** The agent whose language model answers (an Interviewer or an Evaluator). */
export type LlmAgent = {
  id?: string;
  name?: string;
};

export type Complete = (
  agent: LlmAgent,
  messages: ChatMessage[],
) => Promise<CompletionOutcome>;

let client: OpenAi | null = null;

/** Sends a chat completion request to OpenAI with default parameters. */
export const complete: Complete = async (_agent, messages) => {
  if (!client) {
    client = new OpenAi({
      organization: OPENAI_ORG_ID,
      apiKey: OPENAI_API_KEY,
    });
  }
  const completion = await client.chat.completions.create({
    messages,
    model: OPENAI_MODEL,
  });
  return {
    content: completion.choices[0]?.message?.content || '',
    provider: 'openai',
    model: OPENAI_MODEL,
    responseModel:
      completion.model && completion.model !== OPENAI_MODEL
        ? completion.model
        : undefined,
    parameters: {},
  };
};
