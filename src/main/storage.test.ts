// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { IpcMainEvent } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import InputType from '../shared/enums/InputType';
import { isRequestFailure } from '../shared/ipc';
import { DeleteAgentChannel } from './channels/agent/DeleteAgentChannel';
import { DeleteOneArtificialAssistantChannel } from './channels/agent/artificial/assistant/DeleteOneArtificialAssistantChannel';
import { GetManyHumanParticipantsChannel } from './channels/agent/human/participant/GetManyHumanParticipantsChannel';
import { DeleteOneAudioChannel } from './channels/audio/DeleteOneAudioChannel';
import { GenerateAudioTranscriptonChannel } from './channels/audio/GenerateAudiosTranscriptionChannel';
import { PostManyAudiosChannel } from './channels/audio/PostAudiosMessageChannel';
import { PostOneAudioChannel } from './channels/audio/PostOneAudioChannel';
import { handleRequest } from './channels/common/handleRequest';
import { PostManyKeyPressEventsChannel } from './channels/event/PostManyKeyPressEventsChannel';
import { CheckExchangeTriggersChannel } from './channels/exchange/CheckExchangeTriggersChannel';
import { CompleteExchangeChannel } from './channels/exchange/CompleteExchangeChannel';
import { DeleteOneExchangeChannel } from './channels/exchange/DeleteOneExchangeChannel';
import { DismissExchangeChannel } from './channels/exchange/DismissExchangeChannel';
import { GetManyExchangesChannel } from './channels/exchange/GetManyExchangesChannel';
import { GetOneExchangeChannel } from './channels/exchange/GetOneExchangeChannel';
import { PostOneExchangeTemplateChannel } from './channels/exchange/PostOneExchangeTemplateChannel';
import { StartExchangeChannel } from './channels/exchange/StartExchangeChannel';
import { DeleteOneExperimentChannel } from './channels/experiment/DeleteOneExperimentChannel';
import {
  ExportExperimentChannel,
  ImportExperimentChannel,
} from './channels/experiment/ExperimentFileChannels';
import { PatchOneExperimentChannel } from './channels/experiment/PatchOneExperimentChannel';
import { PostOneExperimentChannel } from './channels/experiment/PostOneExperimentChannel';
import { PatchOneInteractionChannel } from './channels/interaction/PatchOneInteractionChannel';
import { SetCurrentExchangeChannel } from './channels/interaction/SetCurrentExchangeChannel';
import { StartInteractionChannel } from './channels/interaction/StartInteractionChannel';
import { GetMessagesChannel } from './channels/message/GetMessagesChannel';
import { PostMessageChannel } from './channels/message/PostMessageChannel';
import { GenerateResponseChannel } from './channels/response/GenerateResponseChannel';
import { PatchOneSimulationChannel } from './channels/simulation/PatchOneSimulationChannel';
import { AppDataSource, closeDatabase, openDatabase } from './data-source';
import { Audio } from './entity/Audio';
import { Exchange } from './entity/Exchange';
import { ExchangeTemplate } from './entity/ExchangeTemplate';
import { Experiment } from './entity/Experiment';
import { HumanParticipant } from './entity/HumanParticipant';
import { Interaction } from './entity/Interaction';
import { InteractionTemplate } from './entity/InteractionTemplate';
import { KeyPressEvent } from './entity/KeyPressEvent';
import { Message } from './entity/Message';
import { Simulation } from './entity/Simulation';
import { Trigger } from './entity/Trigger';
import { applyImportPlan } from './experimentFile/applyImport';
import type { ImportPlan } from './experimentFile/planImport';
import type { IpcChannel } from './interfaces/IpcChannel';
import { loadExchange } from './quiet/exchangeService';
import { addParticipantsToExperiment } from './quiet/instantiate';
import { findOne } from './utils/findOne';

/**
 * What an interview leaves in the database. The tables and the requests are
 * the app's own; only the file is missing, because the database is in memory.
 */
const home = vi.hoisted(() => ({ folder: '/nowhere' }));
const voice = vi.hoisted(() => ({
  status: { available: true, missing: [] as string[] },
  transcribeFile: vi.fn(),
}));
const log = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));
const screen = vi.hoisted(() => ({
  window: null as object | null,
  dialog: { showOpenDialog: vi.fn(), showSaveDialog: vi.fn() },
}));
vi.mock('electron', () => ({
  app: {
    isPackaged: true,
    getPath: (name: string): string =>
      name === 'userData' ? home.folder : `${home.folder}/${name}`,
    getVersion: (): string => '1.0.0',
  },
  BrowserWindow: { fromWebContents: (): unknown => screen.window },
  dialog: screen.dialog,
}));
vi.mock('electron-log/main', () => ({ default: log }));
vi.mock('./voice', () => ({
  currentVoiceTools: (): object => ({
    paths: { ffmpeg: 'ffmpeg', whisper: 'whisper', model: 'model' },
    status: voice.status,
  }),
}));
vi.mock('./voice/transcribe', () => ({
  transcribeFile: voice.transcribeFile,
}));

const EMAIL = 'researcher@example.org';
const DESIGN: ImportPlan = {
  interviewers: [
    {
      key: 'interviewer',
      name: 'Interviewer',
      description: 'Ask one question at a time.',
      model: {
        provider: 'openai',
        model: 'a-model',
        parameters: { temperature: 0.2 },
        baseUrl: null,
      },
    } as ImportPlan['interviewers'][number],
  ],
  evaluators: [
    { key: 'judge', name: 'Judge', description: 'Answer yes or no.' },
  ],
  triggers: [
    {
      key: 'told',
      name: 'Told',
      description: 'Whether the walk was described',
      criteria: 'The participant has described the walk.',
      evaluator: 'judge',
    },
  ],
  exchangeTemplates: [
    {
      key: 'walk',
      name: 'The walk',
      description: 'What happened',
      instructions: 'Ask about the walk.',
      cue: 'How was the walk?',
      inputType: InputType.Text,
      softLimit: 2,
      hardLimit: 4,
      timeLimit: 60,
      participantInstructionsOnComplete: 'You can go on.',
      participantInstructionsOnHardComplete: 'Please go on.',
      assistant: 'interviewer',
      triggers: ['told'],
    },
    {
      key: 'rating',
      name: 'Rating',
      description: 'One number',
      instructions: 'Do not ask.',
      cue: 'How tired were you, from 1 to 7?',
      inputType: InputType.Scale,
      softLimit: 0,
      hardLimit: 0,
      timeLimit: 0,
      participantInstructionsOnComplete: '',
      participantInstructionsOnHardComplete: '',
      assistant: 'interviewer',
      triggers: [],
    },
    {
      key: 'notes',
      name: 'Notes',
      description: 'Nobody asks',
      instructions: '',
      cue: '',
      inputType: InputType.Text,
      softLimit: 0,
      hardLimit: 0,
      timeLimit: 0,
      participantInstructionsOnComplete: '',
      participantInstructionsOnHardComplete: '',
      assistant: null,
      triggers: [],
    },
  ],
  interactionTemplates: [
    {
      key: 'after',
      name: 'After the walk',
      description: 'At home',
      modelInstructions: 'The participant is tired.',
      participantInstructions: 'Take a seat.',
      participantInstructionsOnComplete: 'Thank you.',
      exchangeTemplates: ['walk', 'rating', 'notes'],
    },
    {
      key: 'later',
      name: 'A week later',
      description: 'By phone',
      modelInstructions: '',
      participantInstructions: '',
      participantInstructionsOnComplete: '',
      exchangeTemplates: ['walk'],
    },
  ],
  experiment: {
    name: 'Walks',
    description: 'Around a lake',
    modelInstructions: 'The participant has walked around a lake.',
    interactionTemplates: ['after', 'later'],
  },
  notices: [],
};

const { manager } = AppDataSource;

/** What the interface gets from a request, or why it gets nothing. */
async function ask<Answer = Record<string, unknown>>(
  channel: IpcChannel,
  params?: unknown,
  responseChannel?: string,
): Promise<Answer> {
  const send = vi.fn();
  const sender = { send, isDestroyed: () => false };
  await handleRequest(channel, { sender } as unknown as IpcMainEvent, {
    params,
    responseChannel,
  });
  const [name, answer] = send.mock.calls[0];
  expect(name).toBe(responseChannel ?? `${channel.getName()}:response`);
  if (isRequestFailure(answer)) throw new Error(answer.requestFailed);
  return answer;
}

/** An Experiment with the design and as many participants. */
async function prepare(count = 1): Promise<{
  experiment: Experiment;
  participants: HumanParticipant[];
}> {
  const experiment = await manager.transaction((inside) =>
    applyImportPlan(inside, DESIGN, EMAIL),
  );
  const participants: HumanParticipant[] = [];
  for (let number = 1; number <= count; number += 1) {
    const participant = new HumanParticipant();
    participant.name = `Participant ${number}`;
    participant.email = EMAIL;
    participants.push(await manager.save(participant));
  }
  await manager.transaction((inside) =>
    addParticipantsToExperiment(
      inside,
      experiment.id,
      participants.map(({ id }) => id),
      EMAIL,
    ),
  );
  return { experiment, participants };
}

const interactionsOf = (
  participant: HumanParticipant,
): Promise<Interaction[]> =>
  manager.find(Interaction, {
    where: { participant: { id: participant.id } },
    order: { order: 'ASC' },
  });
const exchangesOf = (interaction: Interaction): Promise<Exchange[]> =>
  manager.find(Exchange, {
    where: { interaction: { id: interaction.id } },
    order: { order: 'ASC' },
  });
const stored = <T extends { id: string }>(
  entity: new () => T,
  id: string,
): Promise<T> => manager.findOneByOrFail(entity, { id } as never);

/** How many rows have been written so far, those with the same values too. */
const written = async (): Promise<number> => {
  const [{ rows }] = await AppDataSource.query(
    'SELECT total_changes() AS rows',
  );
  return rows;
};

/** The first interview of a participant, with its Exchanges in order. */
async function interview(): Promise<{
  experiment: Experiment;
  participant: HumanParticipant;
  interaction: Interaction;
  exchanges: Exchange[];
}> {
  const { experiment, participants } = await prepare();
  const [interaction] = await interactionsOf(participants[0]);
  return {
    experiment,
    participant: participants[0],
    interaction,
    exchanges: await exchangesOf(interaction),
  };
}

const reply = (
  exchange: Exchange,
  participant: HumanParticipant,
  content: string,
): Promise<Message> =>
  ask<Message>(new PostMessageChannel(), {
    exchangeId: exchange.id,
    content,
    sender: { id: participant.id, type: 'user' },
    inputType: InputType.Text,
  });

/**
 * Sets the clock of the app, but not the one of the database, which gives the
 * cues their time: they have to be older than all that follows.
 */
const at = (time: string): Date => {
  const date = new Date(`2040-01-01T${time}Z`);
  vi.setSystemTime(date);
  return date;
};

/**
 * Opens the database, with ids that go down. They are random otherwise, and a
 * query that has lost its condition could find the right entry by chance.
 */
async function open(): Promise<void> {
  let id = 1e6;
  await openDatabase();
  AppDataSource.subscribers.push({
    beforeInsert: ({ entity }) => {
      if (entity) entity.id ??= String((id -= 1));
    },
  });
}

beforeAll(async () => {
  AppDataSource.setOptions({ database: ':memory:' } as never);
  await open();
});
afterAll(() => AppDataSource.destroy());

beforeEach(async () => {
  home.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-storage-'));
  vi.useFakeTimers({ toFake: ['Date'] });
  await AppDataSource.query('PRAGMA foreign_keys = OFF');
  for (const { tableName } of AppDataSource.entityMetadatas) {
    await AppDataSource.query(`DELETE FROM "${tableName}"`);
  }
  await AppDataSource.query('PRAGMA foreign_keys = ON');
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(home.folder, { recursive: true, force: true });
});

describe('a design', () => {
  it('is refused as a whole if something in it leads nowhere', async () => {
    const [first, second] = DESIGN.interactionTemplates;
    const broken = {
      ...DESIGN,
      interactionTemplates: [
        first,
        { ...second, exchangeTemplates: ['nothing'] },
      ],
    };
    await expect(
      manager.transaction((inside) => applyImportPlan(inside, broken, EMAIL)),
    ).rejects.toThrow('Unknown exchange "nothing".');
    for (const entity of [ExchangeTemplate, InteractionTemplate, Trigger]) {
      expect(await manager.count(entity as never)).toBe(0);
    }
  });

  it('is stored as it was planned', async () => {
    const { id } = await applyImportPlan(manager, DESIGN, EMAIL);
    const experiment = await manager.findOneOrFail(Experiment, {
      where: { id },
      relations: {
        interactionTemplates: { interactionTemplate: true },
        participants: true,
      },
    });
    expect(experiment).toMatchObject({
      email: EMAIL,
      name: 'Walks',
      description: 'Around a lake',
      modelInstructions: 'The participant has walked around a lake.',
      participants: [],
    });

    const templates = await manager.find(InteractionTemplate, {
      relations: { exchangeTemplates: { exchangeTemplate: true } },
    });
    expect(templates).toHaveLength(2);
    const linked = [...experiment.interactionTemplates].sort(
      (a, b) => a.order - b.order,
    );
    expect(linked.map(({ order }) => order)).toEqual([0, 1]);
    for (const [index, planned] of DESIGN.interactionTemplates.entries()) {
      const { key, exchangeTemplates, ...values } = planned;
      const template = templates.find(({ name }) => name === values.name);
      expect(template, key).toMatchObject({ ...values, email: EMAIL });
      expect(linked[index].interactionTemplate.id).toBe(template?.id);
      const names = (template?.exchangeTemplates ?? [])
        .sort((a, b) => a.order - b.order)
        .map(({ order, exchangeTemplate }) => [order, exchangeTemplate.name]);
      expect(names).toEqual(
        exchangeTemplates.map((exchange, order) => [
          order,
          DESIGN.exchangeTemplates.find((item) => item.key === exchange)?.name,
        ]),
      );
    }

    const exchangeTemplates = await manager.find(ExchangeTemplate, {
      relations: { triggers: { evaluator: true } },
    });
    expect(exchangeTemplates).toHaveLength(3);
    for (const {
      key,
      assistant,
      triggers,
      ...values
    } of DESIGN.exchangeTemplates) {
      const template = exchangeTemplates.find(
        ({ name }) => name === values.name,
      );
      expect(template, key).toMatchObject({ ...values, email: EMAIL });
      if (assistant) {
        expect(template?.assistant).toMatchObject({
          type: 'ArtificialAssistant',
          email: EMAIL,
          name: 'Interviewer',
          description: 'Ask one question at a time.',
          provider: 'openai',
          model: 'a-model',
          parameters: { temperature: 0.2 },
          baseUrl: null,
        });
      } else {
        expect(template?.assistant).toBeNull();
      }
      expect(template?.triggers).toHaveLength(triggers.length);
      for (const trigger of template?.triggers ?? []) {
        expect(trigger).toMatchObject({
          email: EMAIL,
          name: 'Told',
          description: 'Whether the walk was described',
          criteria: 'The participant has described the walk.',
          evaluator: {
            type: 'ArtificialEvaluator',
            email: EMAIL,
            name: 'Judge',
            description: 'Answer yes or no.',
          },
        });
      }
    }
  });

  it.each([
    ['evaluator', { evaluators: [] }, 'judge'],
    ['interviewer', { interviewers: [] }, 'interviewer'],
    ['criterion', { triggers: [] }, 'told'],
    ['exchange', { exchangeTemplates: [] }, 'walk'],
    ['interaction', { interactionTemplates: [] }, 'after'],
  ])('is not stored without the %s it names', async (what, change, key) => {
    await expect(
      manager.transaction((inside) =>
        applyImportPlan(inside, { ...DESIGN, ...change }, EMAIL),
      ),
    ).rejects.toThrow(`Unknown ${what} "${key}".`);
    // nor any part of it
    for (const { tableName } of AppDataSource.entityMetadatas) {
      expect(
        await AppDataSource.query(`SELECT * FROM "${tableName}"`),
        tableName,
      ).toEqual([]);
    }
  });
});

describe('what is made by hand', () => {
  it('can leave out what is optional', async () => {
    const request = { email: EMAIL, name: 'Alone' };
    const template = await ask(new PostOneExchangeTemplateChannel(), request);
    expect(
      await manager.find(ExchangeTemplate, { relations: { triggers: true } }),
    ).toMatchObject([{ id: template.id, name: 'Alone', triggers: [] }]);
    await ask(new PostOneExperimentChannel(), {
      ...request,
      participants: [],
      interactionTemplates: [],
    });
    expect(await manager.find(Experiment)).toMatchObject([
      { name: 'Alone', modelInstructions: '' },
    ]);
  });
});

describe('a file', () => {
  /** What the channel hands to a dialog, with and without a window. */
  const optionsOf = (dialog: ReturnType<typeof vi.fn>): unknown => {
    const call = dialog.mock.calls[0];
    expect(call).toHaveLength(screen.window ? 2 : 1);
    if (screen.window) expect(call[0]).toBe(screen.window);
    return call[call.length - 1];
  };

  it('is chosen in a dialog of the window, if there still is one', async () => {
    const { experiment } = await prepare();
    const filePath = path.join(home.folder, 'documents/walks.botticelli.json');
    fs.mkdirSync(path.dirname(filePath));
    const { showOpenDialog, showSaveDialog } = screen.dialog;
    for (const window of [{}, null]) {
      screen.window = window;
      for (const dialog of [showOpenDialog, showSaveDialog]) dialog.mockReset();
      showSaveDialog.mockResolvedValue({ canceled: false, filePath });
      showOpenDialog.mockResolvedValue({
        canceled: false,
        filePaths: [filePath],
      });
      expect(
        await ask(new ExportExperimentChannel(), {
          id: experiment.id,
          sessions: true,
        }),
      ).toEqual({
        ok: true,
        canceled: false,
        fileName: path.basename(filePath),
      });
      expect(optionsOf(showSaveDialog)).toMatchObject({
        defaultPath: filePath,
      });
      expect(
        await ask(new ImportExperimentChannel(), { email: EMAIL }),
      ).toMatchObject({
        ok: true,
        canceled: false,
        experiment: { name: 'Walks' },
      });
      expect(optionsOf(showOpenDialog)).toMatchObject({
        properties: ['openFile'],
      });
    }
    expect(await manager.countBy(Experiment, { name: 'Walks' })).toBe(3);
  });
});

describe('adding participants', () => {
  it('gives each of them a copy of the design', async () => {
    const { experiment, participants } = await prepare(2);
    const { participants: linked } = await manager.findOneOrFail(Experiment, {
      where: { id: experiment.id },
      relations: { participants: true },
    });
    expect(linked.map(({ id }) => id).sort()).toEqual(
      participants.map(({ id }) => id).sort(),
    );

    for (const participant of participants) {
      const interactions = await interactionsOf(participant);
      expect(interactions).toHaveLength(2);
      for (const [index, planned] of DESIGN.interactionTemplates.entries()) {
        const { key, exchangeTemplates, ...values } = planned;
        const interaction = interactions[index];
        expect(interaction, key).toMatchObject({
          ...values,
          email: EMAIL,
          order: index,
          started: false,
          startedAt: null,
          completed: false,
          completedAt: null,
        });
        const exchanges = await exchangesOf(interaction);
        expect(exchanges).toHaveLength(exchangeTemplates.length);
        expect(interaction.currentExchange).toBe(exchanges[0].id);
        for (const [order, exchange] of exchanges.entries()) {
          const plan = DESIGN.exchangeTemplates.find(
            (item) => item.key === exchangeTemplates[order],
          );
          const {
            key: name,
            assistant,
            triggers,
            ...rest
          } = plan as never as ImportPlan['exchangeTemplates'][number];
          expect(exchange, name).toMatchObject({
            ...rest,
            email: EMAIL,
            order,
            next: exchanges[order + 1]?.id ?? null,
            started: false,
            startedAt: null,
            completed: false,
            completedAt: null,
            completedBy: null,
            dismissed: false,
            dismissedAt: null,
          });
          expect(exchange.assistant?.name ?? null).toBe(
            assistant && 'Interviewer',
          );
          const { triggers: criteria } = await manager.findOneOrFail(Exchange, {
            where: { id: exchange.id },
            relations: { triggers: true },
          });
          expect(criteria.map((trigger) => trigger.name)).toEqual(
            triggers.map(() => 'Told'),
          );
          // it begins with its cue, if it has one
          expect(
            exchange.messages.map(({ content, inputType }) => [
              content,
              inputType,
            ]),
          ).toEqual(rest.cue ? [[rest.cue, InputType.Text]] : []);
        }
      }
    }
  });
});

describe('adding somebody who takes part already', () => {
  it('changes nothing', async () => {
    const { experiment, participants } = await prepare();
    const again = await manager.transaction((inside) =>
      addParticipantsToExperiment(
        inside,
        experiment.id,
        [participants[0].id],
        EMAIL,
      ),
    );
    expect(again).toBe(0);
    expect(await interactionsOf(participants[0])).toHaveLength(2);
  });
});

describe('an interview', () => {
  /** Asks twice at once, as the page often does. The first time counts. */
  const askTwice = async (
    channel: IpcChannel,
    params: unknown,
    first: string,
    second: string,
  ): Promise<{ time: Date; answer: Record<string, unknown> }> => {
    const time = at(first);
    const answers = [ask(channel, params)];
    at(second);
    answers.push(ask(channel, params));
    const [answer, other] = await Promise.all(answers);
    expect(other).toEqual(answer);
    return { time, answer };
  };

  it('starts and ends once, however often that is asked for', async () => {
    const { interaction, exchanges } = await interview();
    const { time: start, answer: started } = await askTwice(
      new StartInteractionChannel(),
      { id: interaction.id },
      '10:00:00.250',
      '10:00:00.300',
    );
    expect(started).toMatchObject({ id: interaction.id, started: true });
    const [first, second, third] = exchanges;
    // the page keeps what it is told, so all of it has to be there
    const whole = {
      id: first.id,
      interaction: { id: interaction.id },
      triggers: [{ name: 'Told' }],
    };
    const { time: firstStart, answer: startedToo } = await askTwice(
      new StartExchangeChannel(),
      { id: first.id },
      '10:00:00.400',
      '10:00:00.450',
    );
    expect(startedToo).toMatchObject({ ...whole, started: true });
    at('10:00:07.000');
    await ask(new StartInteractionChannel(), { id: interaction.id });
    await ask(new StartExchangeChannel(), { id: first.id });
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      started: true,
      startedAt: start,
      completed: false,
      currentExchange: first.id,
    });
    expect(await stored(Exchange, first.id)).toMatchObject({
      started: true,
      startedAt: firstStart,
    });

    const end = at('10:05:00.125');
    const ended = await ask(new CompleteExchangeChannel(), { id: first.id });
    expect(ended).toMatchObject({ ...whole, completed: true });
    at('10:05:03.000');
    await ask(new CompleteExchangeChannel(), { id: first.id });
    expect(await stored(Exchange, first.id)).toMatchObject({
      completed: true,
      completedAt: end,
      completedBy: 'manual',
      dismissed: false,
    });

    const { time: left, answer: over } = await askTwice(
      new DismissExchangeChannel(),
      { id: first.id },
      '10:06:00.500',
      '10:06:00.600',
    );
    expect(over).toMatchObject({ ...whole, dismissed: true });
    at('10:06:00.900');
    const before = await written();
    await ask(new DismissExchangeChannel(), { id: first.id });
    expect(await written()).toBe(before);
    expect(await stored(Exchange, first.id)).toMatchObject({
      dismissed: true,
      dismissedAt: left,
    });
    // twice "Done" leads to the next Exchange, not to the one after it
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      currentExchange: second.id,
      completed: false,
      completedAt: null,
    });

    await ask(new DismissExchangeChannel(), { id: second.id });
    expect((await stored(Interaction, interaction.id)).currentExchange).toBe(
      third.id,
    );
    const last = at('10:20:00.750');
    await ask(new DismissExchangeChannel(), { id: third.id });
    at('10:21:00.000');
    await ask(new DismissExchangeChannel(), { id: third.id });
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      currentExchange: null,
      completed: true,
      completedAt: last,
    });
  });

  it('leaves the interviews of others alone', async () => {
    const { interaction, exchanges } = await interview();
    const other = await interview();
    await ask(new StartInteractionChannel(), { id: interaction.id });
    await ask(new StartExchangeChannel(), { id: exchanges[0].id });
    await ask(new DismissExchangeChannel(), { id: exchanges[0].id });
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      started: true,
      currentExchange: exchanges[1].id,
    });
    expect(await stored(Interaction, other.interaction.id)).toMatchObject({
      started: false,
      currentExchange: other.exchanges[0].id,
    });
    expect(await stored(Exchange, other.exchanges[0].id)).toMatchObject({
      started: false,
      dismissed: false,
    });
  });

  it('starts and ends nothing if a request does not say what', async () => {
    const { interaction, exchanges } = await interview();
    for (const channel of [
      new StartInteractionChannel(),
      new StartExchangeChannel(),
      new DismissExchangeChannel(),
    ]) {
      expect(await ask(channel, {})).toBeNull();
      expect(await ask(channel)).toBeNull();
    }
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      started: false,
    });
    expect(await stored(Exchange, exchanges[0].id)).toMatchObject({
      started: false,
      dismissed: false,
    });
  });
});

describe('what is said', () => {
  it('is stored with who said it, when, and how it was typed', async () => {
    const { participant, exchanges } = await interview();
    const [first] = exchanges;
    const now = at('10:00:09.875');
    const answer = await reply(first, participant, 'Fine, <b>thanks</b>.\n');
    expect(answer).toMatchObject({
      content: 'Fine, <b>thanks</b>.\n',
      inputType: InputType.Text,
      sender: { id: participant.id },
    });
    const [message] = await manager.find(Message, {
      where: { id: answer.id },
      relations: { exchange: true, sender: true },
    });
    expect(message).toMatchObject({
      content: 'Fine, <b>thanks</b>.\n',
      inputType: InputType.Text,
      createdAt: now,
      generation: null,
      exchange: { id: first.id },
      sender: { id: participant.id },
    });

    const keys = await ask<KeyPressEvent[]>(
      new PostManyKeyPressEventsChannel(),
      {
        messageId: answer.id,
        keyPressEvents: [
          { key: 'F', timestamp: 1000.5, timeOrigin: 1_700_000_000_000.25 },
          // as an earlier version of the page sent them
          { key: 'Enter', timestamp: 1200, timeOrigin: undefined },
        ],
      },
    );
    expect(keys).toHaveLength(2);
    const events = await manager.find(KeyPressEvent, {
      where: { message: { id: answer.id } },
      order: { timestamp: 'ASC' },
    });
    expect(
      events.map(({ key, timestamp, timeOrigin }) => [
        key,
        timestamp,
        timeOrigin,
      ]),
    ).toEqual([
      ['F', 1000.5, 1_700_000_000_000.25],
      ['Enter', 1200, null],
    ]);
  });

  it('is shown in its own Exchange only', async () => {
    const { participant, exchanges } = await interview();
    const [first, second, third] = exchanges;
    await reply(first, participant, 'One.');
    await reply(second, participant, 'Two.');
    const shown = async (exchangeId?: string): Promise<string[]> =>
      (await ask<Message[]>(new GetMessagesChannel(), { exchangeId })).map(
        ({ content }) => content,
      );
    expect((await shown(first.id)).sort()).toEqual([
      'How was the walk?',
      'One.',
    ]);
    expect((await shown(second.id)).sort()).toEqual([
      'How tired were you, from 1 to 7?',
      'Two.',
    ]);
    expect(await shown(third.id)).toEqual([]);
    // no Exchange has no messages, rather than those of all
    expect(await shown(undefined)).toEqual([]);
    expect(await shown('')).toEqual([]);
  });

  it('is refused without a sender or an Exchange', async () => {
    const { participant, exchanges } = await interview();
    const post = (params: object): Promise<Record<string, unknown>> =>
      ask(new PostMessageChannel(), {
        exchangeId: exchanges[0].id,
        content: 'Hello.',
        sender: { id: participant.id },
        inputType: InputType.Text,
        ...params,
      });
    for (const sender of [undefined, {}, { id: 'nobody' }]) {
      expect(await post({ sender })).toEqual({ error: 'Invalid sender' });
    }
    expect(await post({ exchangeId: 'nothing' })).toEqual({
      error: 'Exchange not found with id nothing',
    });
    expect(await post({ exchangeId: undefined })).toEqual({
      error: 'Exchange not found with id undefined',
    });
    expect(await ask(new PostMessageChannel())).toEqual({});
    expect(await ask(new GetMessagesChannel())).toEqual({});
    await expect(
      ask(new PostManyKeyPressEventsChannel(), {
        messageId: 'nothing',
        keyPressEvents: [{ key: 'a', timestamp: 1 }],
      }),
    ).rejects.toThrow('Message not found');
    // only the cues are there
    expect(await manager.countBy(Message, { content: 'Hello.' })).toBe(0);
    expect(await manager.count(KeyPressEvent)).toBe(0);
  });

  it('says so if it cannot be stored', async () => {
    const { participant, exchanges } = await interview();
    await AppDataSource.query(
      `CREATE TRIGGER full BEFORE INSERT ON message
       BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`,
    );
    try {
      expect(await reply(exchanges[0], participant, 'Hello.')).toEqual({
        error: 'Failed to save message',
        detail: expect.stringContaining('database or disk is full'),
      });
    } finally {
      await AppDataSource.query('DROP TRIGGER full');
    }
    expect(log.error).toHaveBeenCalled();
  });
});

describe('a Question', () => {
  const answered = {
    content: 'What did you see there?',
    provider: 'openai',
    model: 'a-model',
    responseModel: 'a-model-2026-01-01',
    parameters: { temperature: 0.2 },
    baseUrl: 'https://models.example.org/v1',
    notes: ['The temperature was left out.'],
  };

  it('is stored with what it was made of', async () => {
    const { participant, exchanges } = await interview();
    await manager.update(
      HumanParticipant,
      { id: participant.id },
      { modelInstructions: 'They speak little.' },
    );
    const [first] = exchanges;
    at('10:00:10.000');
    const answer = await reply(first, participant, 'Fine.');
    const complete = vi.fn(async (agent: { type: string }) => {
      at('10:00:12.500');
      return agent.type === 'ArtificialEvaluator'
        ? { ...answered, content: 'No.' }
        : answered;
    });
    const send = vi.fn();
    at('10:00:11.000');
    await new GenerateResponseChannel(complete as never).handle(
      { sender: { send } } as unknown as IpcMainEvent,
      {
        params: { exchangeId: first.id, interactionId: '' },
        responseChannel: 'reply',
      },
    );
    const question = await manager.findOneOrFail(Message, {
      where: { content: answered.content },
      relations: { exchange: true, sender: true },
    });
    const { interactionTemplates } = DESIGN;
    expect(question).toMatchObject({
      exchange: { id: first.id },
      sender: { name: 'Interviewer' },
      createdAt: new Date('2040-01-01T10:00:12.500Z'),
      generation: {
        provider: 'openai',
        model: 'a-model',
        responseModel: 'a-model-2026-01-01',
        parameters: { temperature: 0.2 },
        baseUrl: 'https://models.example.org/v1',
        notes: ['The temperature was left out.'],
        requestedAt: '2040-01-01T10:00:12.500Z',
        respondedAt: '2040-01-01T10:00:12.500Z',
        layers: [
          { layer: 'interviewer', content: 'Ask one question at a time.' },
          {
            layer: 'experiment',
            content: DESIGN.experiment.modelInstructions,
          },
          { layer: 'participant', content: 'They speak little.' },
          {
            layer: 'interaction',
            content: interactionTemplates[0].modelInstructions,
          },
          { layer: 'exchange', content: 'Ask about the walk.' },
        ],
        historyMessageIds: [expect.any(String), answer.id],
      },
    });
    // first the answer to who asked, and then the news for every page
    expect(send.mock.calls).toEqual([
      ['reply', expect.objectContaining({ id: question.id })],
      ['messages:changed', { exchangeId: first.id, messageId: question.id }],
    ]);
  });

  it('needs its own Exchange alone, however many there are', async () => {
    const { participant, exchanges } = await interview();
    await reply(exchanges[0], participant, 'Fine.');
    const exchange = await loadExchange(exchanges[0].id);
    expect(exchange).toMatchObject({
      assistant: { name: 'Interviewer' },
      triggers: [{ evaluator: { name: 'Judge' } }],
    });
    // the messages are asked for by themselves
    expect(exchange?.messages).toBeUndefined();
    expect(exchange?.interaction.exchanges).toBeUndefined();
  });
});

describe('a Question that cannot be asked', () => {
  const respond = (
    complete: () => unknown,
    params?: object,
  ): Promise<unknown> =>
    ask(new GenerateResponseChannel(complete as never), params);

  it('is answered with the reason', async () => {
    const { participant, exchanges } = await interview();
    const [first] = exchanges;
    await reply(first, participant, 'Fine.');
    const before = await manager.count(Message);
    const overloaded = vi.fn().mockRejectedValue(new Error('Too many people.'));
    for (const [params, error] of [
      [undefined, 'Missing exchangeId in request'],
      [{ exchangeId: '' }, 'Missing exchangeId in request'],
      [{ exchangeId: 'nothing' }, 'Exchange not found for ID: nothing'],
      [
        { exchangeId: first.id },
        'Could not generate a response: Too many people.',
      ],
    ] as const) {
      expect(await respond(overloaded, params)).toEqual({ error });
    }
    expect(await manager.count(Message)).toBe(before);
  });

  it('is none where nobody asks', async () => {
    const { participant, exchanges } = await interview();
    const [, , notes] = exchanges;
    await reply(notes, participant, 'Nothing else.');
    const nobody = vi.fn();
    expect(await respond(nobody, { exchangeId: notes.id })).toBeNull();
    expect(nobody).not.toHaveBeenCalled();
  });
});

describe('the end of an Exchange', () => {
  const check = (id?: string): Promise<Record<string, unknown>> =>
    ask(new CheckExchangeTriggersChannel(), { id });

  it('is stored with the condition that came first', async () => {
    const { participant, exchanges } = await interview();
    const [first, second] = exchanges;
    at('10:00:00.000');
    await ask(new StartExchangeChannel(), { id: first.id });
    await ask(new StartExchangeChannel(), { id: second.id });
    await reply(first, participant, 'One.');
    at('10:00:59.999');
    expect(await check(first.id)).toMatchObject({ completed: false });
    const end = at('10:01:00.000');
    expect(await check(first.id)).toMatchObject({
      id: first.id,
      completed: true,
      completedBy: 'time',
      triggers: [{ name: 'Told', evaluator: { name: 'Judge' } }],
    });
    // the second reply comes too late to be the reason
    at('10:01:05.000');
    await reply(first, participant, 'Two.');
    await check(first.id);
    expect(await stored(Exchange, first.id)).toMatchObject({
      completed: true,
      completedAt: end,
      completedBy: 'time',
    });

    // a rating takes one reply, and its cue is not one
    expect(await check(second.id)).toMatchObject({ completed: false });
    await reply(second, participant, '5');
    expect(await check(second.id)).toMatchObject({
      completed: true,
      completedBy: 'replies',
    });
  });

  it('needs an Exchange', async () => {
    await interview();
    const missing = { error: 'Exchange not found' };
    expect(await check('nothing')).toEqual(missing);
    expect(await check(undefined)).toEqual(missing);
    expect(await ask(new CheckExchangeTriggersChannel())).toEqual(missing);
  });
});

describe('the way through an interview', () => {
  const current = async ({ id }: Interaction): Promise<string | null> =>
    (await stored(Interaction, id)).currentExchange;
  const goTo = (
    interaction?: Interaction,
    exchange?: Exchange,
  ): Promise<Record<string, unknown>> =>
    ask(new SetCurrentExchangeChannel(), {
      interactionId: interaction?.id,
      currentExchangeId: exchange?.id,
    });

  it('leaves out what is over', async () => {
    const { interaction, exchanges } = await interview();
    const [first, second, third] = exchanges;
    await ask(new StartInteractionChannel(), { id: interaction.id });
    // the researcher takes the participant to the second one, and back
    expect(await goTo(interaction, second)).toMatchObject({
      id: interaction.id,
      currentExchange: second.id,
    });
    await ask(new DismissExchangeChannel(), { id: second.id });
    expect(await current(interaction)).toBe(third.id);
    await goTo(interaction, first);
    await ask(new DismissExchangeChannel(), { id: first.id });
    expect(await current(interaction)).toBe(third.id);
  });

  it('does not end before it has begun', async () => {
    const { interaction, exchanges } = await interview();
    for (const { id } of exchanges) {
      await ask(new DismissExchangeChannel(), { id });
    }
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      currentExchange: null,
      completed: false,
      completedAt: null,
    });
    // and there is nothing to go through then
    const now = at('11:00:00.000');
    await ask(new StartInteractionChannel(), { id: interaction.id });
    expect(await stored(Interaction, interaction.id)).toMatchObject({
      startedAt: now,
      completed: true,
      completedAt: now,
    });
  });

  it('leads to its own Exchanges only', async () => {
    const { participants } = await prepare(2);
    const [mine] = await interactionsOf(participants[0]);
    const [other] = await interactionsOf(participants[1]);
    const [first] = await exchangesOf(mine);
    const [foreign] = await exchangesOf(other);
    await goTo(mine, foreign);
    await goTo(mine, undefined);
    expect(await current(mine)).toBe(first.id);
    expect(await goTo(undefined, first)).toBeNull();
    expect(await ask(new SetCurrentExchangeChannel())).toBeNull();
  });

  it('goes on after an Exchange that is deleted', async () => {
    const { interaction, exchanges } = await interview();
    const [first, second, third] = exchanges;
    // one in the middle: the one before leads to the one after
    await ask(new DeleteOneExchangeChannel(), { id: second.id });
    expect((await stored(Exchange, first.id)).next).toBe(third.id);
    expect(await current(interaction)).toBe(first.id);
    // the one where the participant is
    await ask(new DeleteOneExchangeChannel(), { id: first.id });
    expect(await current(interaction)).toBe(third.id);
    expect((await exchangesOf(interaction)).map(({ id }) => id)).toEqual([
      third.id,
    ]);
    // one that does not exist changes nothing
    for (const params of [{ id: 'nothing' }, {}, undefined]) {
      await ask(new DeleteOneExchangeChannel(), params);
    }
    expect(await current(interaction)).toBe(third.id);
    expect((await stored(Exchange, third.id)).next).toBeNull();
  });

  it('does not end where an earlier version has left a gap', async () => {
    const { interaction, exchanges } = await interview();
    const [first, second, third] = exchanges;
    await ask(new StartInteractionChannel(), { id: interaction.id });
    await AppDataSource.query('DELETE FROM exchange WHERE id = ?', [second.id]);
    await ask(new DismissExchangeChannel(), { id: first.id });
    expect((await stored(Interaction, interaction.id)).completed).toBe(false);
    // the researcher can take the participant on
    await goTo(interaction, third);
    expect(await current(interaction)).toBe(third.id);
  });

  it('ends for an Exchange that belongs to no Interaction any more', async () => {
    // earlier versions had a form that took Exchanges out of interviews
    const { interaction, exchanges } = await interview();
    const [first, second] = exchanges;
    await AppDataSource.query(
      'UPDATE exchange SET interactionId = NULL WHERE id IN (?, ?)',
      [first.id, second.id],
    );
    await ask(new DismissExchangeChannel(), { id: first.id });
    expect((await stored(Exchange, first.id)).dismissed).toBe(true);
    expect(await current(interaction)).toBe(first.id);
    await ask(new DeleteOneExchangeChannel(), { id: second.id });
    expect(await manager.countBy(Exchange, { id: second.id })).toBe(0);
  });

  it('answers with nothing if there is no such thing', async () => {
    await interview();
    for (const channel of [
      new StartInteractionChannel(),
      new StartExchangeChannel(),
      new CompleteExchangeChannel(),
      new DismissExchangeChannel(),
      new GetOneExchangeChannel(),
    ]) {
      for (const params of [undefined, {}, { id: 'nothing' }]) {
        expect(await ask(channel, params), channel.getName()).toBeNull();
      }
    }
    // none of them has started or ended another one instead
    expect(await manager.countBy(Interaction, { started: true })).toBe(0);
    for (const change of ['started', 'completed', 'dismissed']) {
      expect(await manager.countBy(Exchange, { [change]: true })).toBe(0);
    }
  });
});

describe('recordings', () => {
  const inFolder = (...names: string[]): string =>
    path.join(home.folder, 'saved_audios', ...names);
  const there = (): string[] =>
    fs.existsSync(inFolder())
      ? fs
          .readdirSync(inFolder(), { recursive: true })
          .map(String)
          .filter((name) => fs.statSync(inFolder(name)).isFile())
          .sort()
      : [];

  const record = (exchange?: Exchange): Promise<Audio> =>
    ask<Audio>(new PostOneAudioChannel(), {
      exchangeId: exchange?.id,
      interactionId: '',
      blobBuffer: new Uint8Array([1, 2, 3]).buffer,
    });
  /** What the page does after "send": the texts, and then the reply. */
  const send = async (
    audios: Audio[],
    exchange: Exchange,
    participant: HumanParticipant,
  ): Promise<Message> => {
    const texts: string[] = [];
    for (const { id, blobPath } of audios) {
      const said = `${texts.length + 1} times around the lake.`;
      voice.transcribeFile.mockImplementationOnce(async ({ wavPath }) => {
        fs.writeFileSync(wavPath, 'a wave');
        fs.writeFileSync(`${wavPath}.txt`, 'as text');
        return said;
      });
      const text = await ask<string>(new GenerateAudioTranscriptonChannel(), {
        blobPath,
        audioId: id,
        exchangeId: exchange.id,
        participantId: participant.id,
      });
      expect(text).toBe(said);
      texts.push(text);
    }
    const message = await reply(exchange, participant, texts.join(' '));
    const kept = await ask<Audio[]>(new PostManyAudiosChannel(), {
      message,
      savedAudios: audios,
    });
    expect(kept.map(({ id }) => id)).toEqual(audios.map(({ id }) => id));
    return message;
  };

  it('are stored with their Exchange, their text and their reply', async () => {
    const { participant, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    expect(audio).toMatchObject({
      blobPath: inFolder(`${audio.id}.webm`),
      transcription: '',
    });
    expect(there()).toEqual([`${audio.id}.webm`]);
    expect([...fs.readFileSync(audio.blobPath as string)]).toEqual([1, 2, 3]);

    const message = await send([audio], exchanges[0], participant);
    expect(voice.transcribeFile).toHaveBeenCalledWith({
      ffmpeg: 'ffmpeg',
      whisper: 'whisper',
      model: 'model',
      input: inFolder(`${audio.id}.webm`),
      wavPath: inFolder(`${audio.id}_resampled.wav`),
    });
    const kept = await manager.findOneOrFail(Audio, {
      where: { id: audio.id },
      relations: { exchange: true, message: true },
    });
    expect(kept).toMatchObject({
      transcription: '1 times around the lake.',
      blobPath: inFolder(message.id, `${audio.id}.webm`),
      exchange: { id: exchanges[0].id },
      message: { id: message.id },
    });
    expect(there()).toEqual(
      [
        `${audio.id}.webm`,
        `${audio.id}_resampled.wav.txt`,
        path.join(message.id, `${audio.id}.webm`),
      ].sort(),
    );
    expect(fs.readFileSync(String(kept.blobPath), 'utf8')).toBe('a wave');
  });

  it('can be several with one reply', async () => {
    const { participant, exchanges } = await interview();
    const [first] = exchanges;
    const audios = [await record(first), await record(first)];
    const message = await send(audios, first, participant);
    expect(
      await Promise.all(
        audios.map(async ({ id }) => (await stored(Audio, id)).transcription),
      ),
    ).toEqual(['1 times around the lake.', '2 times around the lake.']);

    // one of them can go alone, and then the other
    const filesOf = ({ id }: Audio): string[] => [
      `${id}.webm`,
      `${id}_resampled.wav.txt`,
      path.join(message.id, `${id}.webm`),
    ];
    expect(there()).toEqual(audios.flatMap(filesOf).sort());
    const [one, other] = audios;
    await ask(new DeleteOneAudioChannel(), { audioId: one.id });
    expect(there()).toEqual(filesOf(other).sort());
    await ask(new DeleteOneAudioChannel(), { audioId: other.id });
    expect(fs.readdirSync(inFolder())).toEqual([]);

    // and one that was never sent; the next one finds its folder
    const unsent = await record(first);
    await ask(new DeleteOneAudioChannel(), { audioId: unsent.id });
    expect(fs.readdirSync(inFolder())).toEqual([]);
  });

  it('stay without a text if nobody understands them', async () => {
    const { participant, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    const params = {
      blobPath: audio.blobPath,
      audioId: audio.id,
      exchangeId: exchanges[0].id,
      participantId: participant.id,
    };
    const transcribe = (all?: object): Promise<unknown> =>
      ask(new GenerateAudioTranscriptonChannel(), all);
    voice.transcribeFile.mockRejectedValueOnce(new Error('It is too quiet.'));
    expect(await transcribe(params)).toEqual({
      error: 'Transcription failed',
      detail: 'It is too quiet.',
    });
    // nor if it is not clear what is asked for
    for (const missing of Object.keys(params)) {
      await expect(transcribe({ ...params, [missing]: '' })).rejects.toThrow(
        'Missing required parameters',
      );
    }
    await expect(transcribe()).rejects.toThrow('Missing required parameters');
    expect((await stored(Audio, audio.id)).transcription).toBe('');
    expect(there()).toEqual([`${audio.id}.webm`]);
  });

  it('leave nothing behind if they are deleted while a text is made of them', async () => {
    const { participant, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    const other = await record(exchanges[0]);
    voice.transcribeFile.mockImplementationOnce(async ({ wavPath }) => {
      await ask(new DeleteOneAudioChannel(), { audioId: audio.id });
      fs.writeFileSync(wavPath, 'a wave');
      fs.writeFileSync(`${wavPath}.txt`, 'as text');
      return 'Too late.';
    });
    await ask(new GenerateAudioTranscriptonChannel(), {
      blobPath: audio.blobPath,
      audioId: audio.id,
      exchangeId: exchanges[0].id,
      participantId: participant.id,
    });
    expect(there()).toEqual([`${other.id}.webm`]);
  });

  it('belong to an Exchange', async () => {
    await interview();
    await expect(record()).rejects.toThrow('Exchange Not Found');
    expect(await ask(new PostOneAudioChannel())).toEqual({});
    expect(there()).toEqual([]);
    expect(await manager.count(Audio)).toBe(0);
  });

  it('leave no file behind if they cannot be stored', async () => {
    const { exchanges } = await interview();
    await AppDataSource.query(
      `CREATE TRIGGER full BEFORE INSERT ON audio
       BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`,
    );
    try {
      await expect(record(exchanges[0])).rejects.toThrow(
        'database or disk is full',
      );
    } finally {
      await AppDataSource.query('DROP TRIGGER full');
    }
    expect(there()).toEqual([]);
  });

  it('are kept with their reply even if something stays behind', async () => {
    const { participant, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    const unlink = vi
      .spyOn(fs.promises, 'unlink')
      .mockRejectedValueOnce(new Error('the file is in use'));
    const message = await send([audio], exchanges[0], participant);
    unlink.mockRestore();
    const { blobPath } = await stored(Audio, audio.id);
    expect(blobPath).toBe(inFolder(message.id, `${audio.id}.webm`));
    expect(fs.readFileSync(String(blobPath), 'utf8')).toBe('a wave');
    expect(log.warn).toHaveBeenCalledWith(
      'a file that is no longer needed could not be deleted:',
      new Error('the file is in use'),
    );
  });

  it('are deleted from the database even if their files are in use', async () => {
    const { experiment, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    const unlink = vi
      .spyOn(fs.promises, 'unlink')
      .mockRejectedValueOnce(
        Object.assign(new Error('the file is in use'), { code: 'EBUSY' }),
      );
    await ask(new DeleteOneExperimentChannel(), { id: experiment.id });
    unlink.mockRestore();
    expect(await manager.count(Audio)).toBe(0);
    expect(there()).toEqual([`${audio.id}.webm`]);
    // nobody else can say so
    expect(log.error).toHaveBeenCalledWith(
      'a file of a recording could not be deleted:',
      expect.objectContaining({ code: 'EBUSY' }),
    );
  });

  it('are kept with a reply only if both are there', async () => {
    const { participant, exchanges } = await interview();
    const audio = await record(exchanges[0]);
    const message = await reply(exchanges[0], participant, 'By hand.');
    const keep = (params?: object): Promise<unknown> =>
      ask(new PostManyAudiosChannel(), params);
    expect(await keep()).toEqual({});
    expect(await keep({ message, savedAudios: [{ id: 'nothing' }] })).toEqual(
      [],
    );
    expect(
      await keep({ message: { id: 'nothing' }, savedAudios: [audio] }),
    ).toEqual([]);
    const { blobPath } = await stored(Audio, audio.id);
    expect(blobPath).toBe(audio.blobPath);
  });

  it('go with what they belong to', async () => {
    const { experiment, participant, exchanges } = await interview();
    const [first, second] = exchanges;
    const sent = await record(first);
    await send([sent], first, participant);
    const unsent = await record(second);
    // a file that this database does not know may belong to another one
    fs.writeFileSync(inFolder('stranger.webm'), 'a sound');

    expect(
      await ask(new DeleteOneAudioChannel(), { audioId: unsent.id }),
    ).toEqual({ deleted: [inFolder(`${unsent.id}.webm`)] });
    expect(await manager.countBy(Audio, { id: unsent.id })).toBe(0);
    expect(await manager.countBy(Audio, { id: sent.id })).toBe(1);
    expect(await ask(new DeleteOneAudioChannel())).toEqual({});
    expect(await ask(new DeleteOneAudioChannel(), { audioId: '../x' })).toEqual(
      { deleted: [], error: 'Invalid recording id.' },
    );

    // another Exchange takes only its own ones with it
    const other = await record(second);
    const before = there();
    await ask(new DeleteOneExchangeChannel(), { id: second.id });
    expect(there()).toEqual(
      before.filter((name) => name !== `${other.id}.webm`),
    );

    await ask(new DeleteOneExperimentChannel(), { id: experiment.id });
    expect(there()).toEqual(['stranger.webm']);
    expect(fs.readdirSync(inFolder())).toEqual(['stranger.webm']);
    for (const entity of [Audio, Exchange, Interaction, Message]) {
      expect(await manager.count(entity as never)).toBe(0);
    }
  });
});

describe('what is shown', () => {
  it('is what a researcher has made, or nobody is known to have made', async () => {
    // earlier versions did not store who had made something
    for (const email of [EMAIL, 'somebody.else@example.org', '']) {
      const participant = new HumanParticipant();
      Object.assign(participant, { name: `Made by "${email}"`, email });
      await manager.save(participant);
    }
    const list = (params?: object): Promise<{ agents: { name: string }[] }> =>
      ask(new GetManyHumanParticipantsChannel(), params);
    const { agents } = await list({ email: EMAIL });
    expect(agents.map(({ name }) => name).sort()).toEqual([
      'Made by ""',
      `Made by "${EMAIL}"`,
    ]);
    // nobody sees anything before signing in
    expect(await list({ email: '' })).toEqual({ agents: [] });
    expect(await list()).toEqual({ agents: [] });
  });

  it('comes with what the list says about it', async () => {
    const { participant } = await interview();
    const { exchanges } = await ask<{ exchanges: Exchange[] }>(
      new GetManyExchangesChannel(),
      { email: EMAIL },
    );
    const walk = {
      name: 'The walk',
      assistant: { name: 'Interviewer' },
      interaction: { participant: { id: participant.id } },
      messages: [{ content: 'How was the walk?' }],
    };
    expect(exchanges).toHaveLength(4);
    expect(exchanges).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Notes' })]),
    );
    expect(exchanges.filter(({ name }) => name === walk.name)).toMatchObject([
      walk,
      walk,
    ]);
  });

  it('says nothing about what was not read with it', async () => {
    const { experiment, interaction, exchanges } = await interview();
    const simulation = await manager.save(new Simulation());
    const partial: [IpcChannel, string][] = [
      [new PatchOneExperimentChannel(), experiment.id],
      [new PatchOneInteractionChannel(), interaction.id],
      [new PatchOneSimulationChannel(), simulation.id],
      [new CheckExchangeTriggersChannel(), exchanges[0].id],
    ];
    for (const [channel, id] of partial) {
      const answer = await ask(channel, { id, name: 'Another name' });
      expect(answer).toMatchObject({ id });
      // it would take the place of what the interface already has
      expect(Object.values(answer), channel.getName()).not.toContain(undefined);
    }
  });

  it('is found however it is asked for, and never by chance', async () => {
    const { participant, exchanges } = await interview();
    const [{ id }] = exchanges;
    for (const params of [{ id }, { query: { id } }]) {
      expect(await ask(new GetOneExchangeChannel(), params)).toMatchObject({
        id,
      });
    }
    expect(await findOne(HumanParticipant, { email: EMAIL })).toMatchObject({
      id: participant.id,
    });
    // part of what is asked for is not known
    for (const unknown of [undefined, null]) {
      expect(
        await findOne(HumanParticipant, { email: EMAIL, id: unknown as never }),
      ).toBeNull();
    }
  });
});

describe('what is deleted', () => {
  it('takes with it what belongs to it, and nothing else', async () => {
    const { participant, experiment, exchanges } = await interview();
    const other = await interview();
    for (const [exchange, person] of [
      [exchanges[0], participant],
      [other.exchanges[0], other.participant],
    ] as const) {
      const message = await reply(exchange, person, 'Hello.');
      await ask(new PostManyKeyPressEventsChannel(), {
        messageId: message.id,
        keyPressEvents: [{ key: 'H', timestamp: 1 }],
      });
    }
    expect(
      await ask(new DeleteOneExperimentChannel(), { id: experiment.id }),
    ).toMatchObject({ affected: 1 });
    expect(await manager.find(Experiment)).toMatchObject([
      { id: other.experiment.id },
    ]);
    expect((await manager.find(Exchange)).map(({ id }) => id).sort()).toEqual(
      expect.arrayContaining(other.exchanges.map(({ id }) => id).sort()),
    );
    expect(await manager.count(Exchange)).toBe(4);
    expect(await manager.countBy(Message, { content: 'Hello.' })).toBe(1);
    expect(await manager.count(KeyPressEvent)).toBe(1);
    // the design can be used again
    expect(await manager.count(ExchangeTemplate)).toBe(6);
    expect(await manager.count(Trigger)).toBe(2);
    expect(await manager.count(HumanParticipant)).toBe(2);
  });

  it('says why it is still there', async () => {
    const { experiment } = await interview();
    await AppDataSource.query(
      `CREATE TRIGGER stuck BEFORE DELETE ON experiment
       BEGIN SELECT RAISE(ABORT, 'disk I/O error'); END`,
    );
    try {
      await expect(
        ask(new DeleteOneExperimentChannel(), { id: experiment.id }),
      ).rejects.toThrow('disk I/O error');
    } finally {
      await AppDataSource.query('DROP TRIGGER stuck');
    }
    expect(await manager.count(Experiment)).toBe(1);
  });

  it('cannot be what something else uses', async () => {
    const { exchanges } = await interview();
    const { assistant } = exchanges[0];
    const remove = new DeleteOneArtificialAssistantChannel();
    await expect(ask(remove, { id: assistant.id })).rejects.toThrow(
      'This cannot be deleted because it is still in use.',
    );
    expect((await stored(Exchange, exchanges[0].id)).assistant).toMatchObject({
      id: assistant.id,
    });
    // nor everything, without saying what
    expect(await ask(remove)).toMatchObject({ affected: 0 });
  });

  it('cannot be somebody who takes part, even without an interview', async () => {
    const { participants } = await prepare(2);
    const [{ id }] = participants;
    await manager.delete(Interaction, { participant: { id } });
    const remove = new DeleteAgentChannel();
    await expect(ask(remove, { id })).rejects.toThrow(
      'This cannot be deleted because it is still in use.',
    );
    expect(await ask(remove)).toMatchObject({ affected: 0 });
    expect(await manager.count(HumanParticipant)).toBe(2);
    // somebody else can go
    const { id: free } = await manager.save(
      Object.assign(new HumanParticipant(), { name: 'Kim', email: EMAIL }),
    );
    expect(await ask(remove, { id: free })).toMatchObject({ affected: 1 });
    expect(await manager.count(HumanParticipant)).toBe(2);
  });
});

describe('closing the database', () => {
  afterEach(open);

  it('waits for what is on its way there', async () => {
    const { participant } = await interview();
    const renamed = ['Robin', 'Kim', 'Sam'].map((name) =>
      manager.save(HumanParticipant, { id: participant.id, name }),
    );
    await closeDatabase();
    expect(AppDataSource.isInitialized).toBe(false);
    await expect(Promise.all(renamed)).resolves.toHaveLength(3);
  });
});

describe('opening the database', () => {
  it('lets SQLite overwrite what is deleted', async () => {
    const [{ secure_delete: secure }] = await AppDataSource.query(
      'PRAGMA secure_delete',
    );
    expect(secure).toBe(1);
    expect(await AppDataSource.query('PRAGMA user_version')).toEqual([
      { user_version: 1 },
    ]);
  });

  it('erases once what earlier versions have deleted', async () => {
    vi.spyOn(AppDataSource, 'initialize').mockResolvedValue(AppDataSource);
    const real = AppDataSource.query.bind(AppDataSource);
    const query = vi.spyOn(AppDataSource, 'query');
    const vacuums = (): number =>
      query.mock.calls.filter(([text]) => text === 'VACUUM').length;
    const version = async (): Promise<unknown> =>
      (await AppDataSource.query('PRAGMA user_version'))[0].user_version;

    await openDatabase();
    expect(vacuums()).toBe(0);

    // without the space for it, the app starts all the same
    await AppDataSource.query('PRAGMA user_version = 0');
    const full = new Error('SQLITE_FULL: database or disk is full');
    query.mockImplementation((text) =>
      text === 'VACUUM' ? Promise.reject(full) : real(text),
    );
    await openDatabase();
    expect(vacuums()).toBe(1);
    expect(log.warn).toHaveBeenCalledWith(
      'the database could not be compacted:',
      full,
    );
    expect(await version()).toBe(0);

    // and tries again the next time
    query.mockImplementation(real);
    await openDatabase();
    expect(vacuums()).toBe(2);
    expect(await version()).toBe(1);
    vi.restoreAllMocks();
  });
});
