// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Protocol } from '../checks/protocol';
import { type ExperimentPlan, writeExperiment } from '../experiments/plan';
import type { App } from './app';
import type { Participant } from './interview';
import { API_KEY, RESEARCHER, goTo, signIn } from './screens';

/** An Experiment that is ready to run. */
export type Prepared = {
  id: string;
  protocol: Protocol;
  participants: Participant[];
};

/**
 * Asks the main process for something and expects it to work. This is how
 * tests get to their own subject quickly: the screens that do the same have
 * tests of their own.
 */
export async function ask<Reply>(
  app: App,
  channel: string,
  params: unknown,
): Promise<Reply> {
  const reply = await app.request<Reply & { error?: string }>(channel, params);
  if (!reply || reply.error) {
    throw new Error(`${channel}: ${reply ? reply.error : 'no reply'}`);
  }
  return reply;
}

/** Saves a key for each hosted provider. */
export async function saveKeys(app: App): Promise<void> {
  for (const provider of ['openai', 'anthropic', 'google']) {
    await ask(app, 'llm:credential:save', { provider, apiKey: API_KEY });
  }
}

/** Brings an Experiment with its participants into the app. */
export async function bring(
  app: App,
  plan: ExperimentPlan,
  participants: Participant[] = [{ name: 'Robin Example' }],
): Promise<Prepared> {
  const file = app.file('experiment.botticelli.json');
  const protocol = writeExperiment(file, plan);
  await saveKeys(app);
  await app.answerDialog(file);
  const { experiment } = await ask<{ experiment: { id: string } }>(
    app,
    'experiment:import',
    { email: RESEARCHER },
  );
  const ids: string[] = [];
  for (const { name, prompt = '' } of participants) {
    const { id } = await ask<{ id: string }>(
      app,
      'agent:human:participant:post:one',
      { email: RESEARCHER, name, description: '', modelInstructions: prompt },
    );
    ids.push(id);
  }
  if (ids.length) {
    await ask(app, 'experiment:participants:add', {
      experimentId: experiment.id,
      participants: ids,
      email: RESEARCHER,
    });
  }
  return { id: experiment.id, protocol, participants };
}

/** Does so as well, and then signs in and opens the Experiment's page. */
export async function prepare(
  app: App,
  plan: ExperimentPlan,
  participants?: Participant[],
): Promise<Prepared> {
  const prepared = await bring(app, plan, participants);
  await signIn(app);
  await goTo(app, `/experiments/${prepared.id}`);
  return prepared;
}
