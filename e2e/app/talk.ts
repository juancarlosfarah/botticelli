// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ModelPlan } from '../experiments/plan';
import type { App } from './app';
import { make } from './make';
import { ask } from './prepare';

/** What the app answers when it has asked the model: a message, or an error. */
export type Reply = { id?: string; content?: string; error?: string };

/**
 * An interview without the screen: the same requests as the chat sends to the
 * main process, one after the other. For tests of what the app asks a model
 * and of what it does with the answer, which need many short conversations.
 */
export class Talk {
  static readonly CUE = 'What did you see?';
  /** What the Interviewer is told, in the order of the prompt layers. */
  static readonly LAYERS = [
    'You ask people about their walks.',
    'They have walked around a lake.',
    'Keep to the walk.',
    'Ask about what they saw.',
  ];

  private constructor(
    private readonly app: App,
    readonly exchange: string,
    private readonly participant: string,
    /** The id of the Interviewer. */
    readonly interviewer: string,
  ) {}

  /**
   * Starts a conversation in an Experiment of its own, with an Interviewer
   * that uses this model, or with one that exists already.
   */
  static async start(
    app: App,
    model: ModelPlan,
    interviewer?: string,
  ): Promise<Talk> {
    const [description, experimentPrompt, interactionPrompt, exchangePrompt] =
      Talk.LAYERS;
    const assistant =
      interviewer ??
      (await make.assistant(app, 'Lake interviewer', {
        description,
        ...model,
      }));
    const exchangeTemplate = await make.exchangeTemplate(app, 'What they saw', {
      assistant,
      instructions: exchangePrompt,
      cue: Talk.CUE,
      softLimit: 0,
    });
    const interactionTemplate = await make.interactionTemplate(app, 'Talk', {
      modelInstructions: interactionPrompt,
      exchangeTemplates: [exchangeTemplate],
    });
    const participant = await make.participant(app, 'Robin Example');
    const experiment = await make.experiment(app, 'A walk', {
      modelInstructions: experimentPrompt,
      interactionTemplates: [interactionTemplate],
      participants: [participant],
    });
    const [{ id }] = await app.database.all<{ id: string }>(
      `SELECT exchange.id FROM exchange
         JOIN interaction ON interaction.id = exchange.interactionId
        WHERE interaction.experimentId = ?`,
      experiment,
    );
    return new Talk(app, id, participant, assistant);
  }

  /** Sends a reply, and waits for what the app makes of it. */
  async say(content: string, patience = 30_000): Promise<Reply> {
    await ask(this.app, 'message:post', {
      exchangeId: this.exchange,
      content,
      sender: { id: this.participant },
      inputType: 'text',
    });
    const reply = await this.app.request<Reply>(
      'response:generate',
      { exchangeId: this.exchange },
      patience,
    );
    if (!reply) throw new Error('response:generate: no reply');
    return reply;
  }

  /** The stored messages, in their order. */
  async messages(): Promise<
    { content: string; generation: Record<string, unknown> | null }[]
  > {
    const rows = await this.app.database.all<{
      content: string;
      generation: string | null;
    }>(
      'SELECT content, generation FROM message WHERE exchangeId = ? ORDER BY rowid',
      this.exchange,
    );
    return rows.map(({ content, generation }) => ({
      content,
      generation: generation ? JSON.parse(generation) : null,
    }));
  }
}
