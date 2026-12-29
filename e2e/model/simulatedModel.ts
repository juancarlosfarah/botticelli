// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type IncomingMessage, type ServerResponse, createServer } from 'http';
import type { AddressInfo } from 'net';

/**
 * A server on this computer that stands in for every language model provider.
 * It keeps each request exactly as it arrived, and answers with fixed text or
 * with one of the failures that a real provider can produce.
 *
 * The app reaches it in two ways: `app/bootstrap.cjs` sends the requests for
 * the hosted providers here, with the host they were meant for at the start
 * of the path, and OpenAI-compatible servers are simply configured with this
 * server's address.
 */
export type Provider = 'openai' | 'anthropic' | 'google' | 'openai-compatible';

const HOSTS: Record<string, Provider> = {
  'api.openai.com': 'openai',
  'api.anthropic.com': 'anthropic',
  'generativelanguage.googleapis.com': 'google',
};

/** What can go wrong with an answer that arrives with HTTP status 200, or never. */
export type Fault =
  /** No answer at all: the app has to give up by itself. */
  | 'timeout'
  /** The connection breaks before the answer. */
  | 'disconnect'
  /** The connection breaks in the middle of the answer. */
  | 'cut-off'
  /** An answer that is not JSON, such as a proxy's error page. */
  | 'not-json'
  /** Valid JSON without any answer in it. */
  | 'no-answer'
  /** An answer whose text is empty. */
  | 'empty'
  /** The model declines to respond. */
  | 'refusal'
  /** The token limit is reached before any text. */
  | 'token-limit';

export type Answer =
  | string
  | { text: string; delayMs?: number; model?: string }
  | { status: number; message?: string; retryAfter?: () => string }
  | { fault: Fault };

export type ModelCall = {
  provider: Provider;
  method: string;
  /** The path at the provider, without the host. */
  path: string;
  /** The model asked for, or an empty text for the list of models. */
  model: string;
  headers: IncomingMessage['headers'];
  /** The parsed JSON body, or null for requests without one. */
  body: Record<string, unknown> | null;
  /** When the request had arrived, in milliseconds since 1970. */
  receivedAt: number;
  answer: Answer;
};

/** Follow-up questions about nothing in particular. */
const QUESTIONS = [
  'Could you say a little more about that?',
  'What did you notice first?',
  'How long did that last?',
  'Was there a moment when it changed?',
  'How would you describe it to someone who was not there?',
  'What happened just before that?',
];

/** The model's fixed answer to its nth request; the number makes it unique. */
export const fixedQuestion = (n: number): string =>
  `${QUESTIONS[(n - 1) % QUESTIONS.length]} (question ${n})`;

const isFault = (answer: Answer): answer is { fault: Fault } =>
  typeof answer === 'object' && 'fault' in answer;

const isHttpError = (answer: Answer): answer is { status: number } =>
  typeof answer === 'object' && 'status' in answer;

/** An answer in the provider's own format. */
function reply(
  provider: Provider,
  requested: string,
  answer: Exclude<Answer, { status: number }>,
): unknown {
  const fault = isFault(answer) ? answer.fault : null;
  const text =
    typeof answer === 'string' ? answer : 'text' in answer ? answer.text : '';
  const model =
    typeof answer === 'object' && 'model' in answer && answer.model
      ? answer.model
      : requested;

  switch (provider) {
    case 'anthropic':
      if (fault === 'no-answer') return { model };
      if (fault === 'refusal') {
        return {
          model,
          content: [],
          stop_reason: 'refusal',
          stop_details: { category: 'simulated' },
        };
      }
      return {
        model,
        content: text ? [{ type: 'text', text }] : [],
        stop_reason: fault === 'token-limit' ? 'max_tokens' : 'end_turn',
      };
    case 'google':
      if (fault === 'no-answer') return { modelVersion: model };
      if (fault === 'refusal') {
        return {
          modelVersion: model,
          promptFeedback: { blockReason: 'OTHER' },
        };
      }
      return {
        modelVersion: model,
        candidates: [
          {
            content: { role: 'model', parts: text ? [{ text }] : [] },
            finishReason: fault === 'token-limit' ? 'MAX_TOKENS' : 'STOP',
          },
        ],
      };
    default:
      if (fault === 'no-answer') return { model, choices: [] };
      return {
        model,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: fault === 'refusal' ? null : text,
              refusal:
                fault === 'refusal' ? 'This is a simulated refusal.' : null,
            },
            finish_reason: fault === 'token-limit' ? 'length' : 'stop',
          },
        ],
      };
  }
}

const errorBody = (provider: Provider, message: string): unknown =>
  provider === 'anthropic'
    ? { type: 'error', error: { type: 'simulated_error', message } }
    : { error: { message, code: 'simulated_error' } };

const modelList = (provider: Provider, models: string[]): unknown =>
  provider === 'google'
    ? {
        models: [
          ...models.map((name) => ({
            name: `models/${name}`,
            supportedGenerationMethods: ['generateContent'],
          })),
          // an embedding model: not one that can hold a conversation
          {
            name: 'models/simulated-embedding',
            supportedGenerationMethods: ['embedContent'],
          },
        ],
      }
    : { data: models.map((id) => ({ id })) };

async function readBody(
  request: IncomingMessage,
): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return chunks.length
    ? JSON.parse(Buffer.concat(chunks).toString('utf8'))
    : null;
}

export class SimulatedModel {
  /** Every request, in the order of arrival. */
  readonly calls: ModelCall[] = [];
  /** What `GET …/models` lists. */
  models = ['simulated-large', 'simulated-small'];
  /** Answers for the next requests, before falling back on `answer`. */
  private readonly queue: Answer[] = [];
  /** The same for the requests to one model. */
  private readonly queues = new Map<string, Answer[]>();
  /** Requests that wait for `release`, or null if none has to wait. */
  private waiting: (() => void)[] | null = null;
  private readonly server = createServer((request, response) => {
    this.handle(request, response).catch((error) => {
      response.writeHead(500).end(String(error));
    });
  });

  static async start(): Promise<SimulatedModel> {
    const model = new SimulatedModel();
    await new Promise<void>((resolve) => {
      model.server.listen(0, '127.0.0.1', resolve);
    });
    return model;
  }

  /** `http://127.0.0.1:<port>`, without a slash at the end. */
  get url(): string {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  /** The base URL to configure for an OpenAI-compatible server. */
  get compatibleBaseUrl(): string {
    return `${this.url}/v1`;
  }

  /** The requests for a text, without those for the list of models. */
  get chats(): ModelCall[] {
    return this.calls.filter(({ method }) => method === 'POST');
  }

  /** Sets the answers to the next requests, one each. */
  next(...answers: Answer[]): void {
    this.queue.push(...answers);
  }

  /** The same for the next requests to the model of this name. */
  nextFor(model: string, ...answers: Answer[]): void {
    this.queues.set(model, [...(this.queues.get(model) ?? []), ...answers]);
  }

  /** Lets every answer wait from now on, until `release` or `releaseAll`. */
  hold(): void {
    this.waiting = [];
  }

  /** Gives the answer that has waited the longest. */
  release(): void {
    this.waiting?.shift()?.();
  }

  /** Gives all answers, and lets no other wait. */
  releaseAll(): void {
    this.waiting?.forEach((go) => go());
    this.waiting = null;
  }

  /** The answer when none is set with `next`; replace it to script a model. */
  answer = (_call: Omit<ModelCall, 'answer'>, n: number): Answer =>
    fixedQuestion(n);

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const url = new URL(request.url ?? '/', this.url);
    const [, first] = url.pathname.split('/');
    const hosted = HOSTS[first];
    const provider = hosted ?? 'openai-compatible';
    const path =
      (hosted ? url.pathname.slice(first.length + 1) : url.pathname) +
      url.search;
    const body = await readBody(request);
    const incoming = {
      provider,
      method: request.method ?? '',
      path,
      // Google names the model in the path, the others in the body
      model:
        provider === 'google'
          ? decodeURIComponent(/models\/([^:]+):/.exec(path)?.[1] ?? '')
          : String(body?.model ?? ''),
      headers: request.headers,
      body,
      receivedAt: Date.now(),
    };

    if (incoming.method === 'GET') {
      const answer = this.queue.shift() ?? '';
      this.calls.push({ ...incoming, answer });
      if (isHttpError(answer) || isFault(answer)) {
        return this.fail(provider, answer, response);
      }
      return send(response, 200, modelList(provider, this.models));
    }

    const answer =
      this.queues.get(incoming.model)?.shift() ??
      this.queue.shift() ??
      this.answer(incoming, this.chats.length + 1);
    this.calls.push({ ...incoming, answer });
    const { waiting } = this;
    if (waiting) await new Promise<void>((go) => waiting.push(go));
    if (
      isHttpError(answer) ||
      (isFault(answer) &&
        ['timeout', 'disconnect', 'cut-off', 'not-json'].includes(answer.fault))
    ) {
      return this.fail(provider, answer, response);
    }
    if (typeof answer === 'object' && 'delayMs' in answer && answer.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, answer.delayMs));
    }
    return send(response, 200, reply(provider, incoming.model, answer));
  }

  private fail(
    provider: Provider,
    answer:
      | { status: number; message?: string; retryAfter?: () => string }
      | {
          fault: Fault;
        },
    response: ServerResponse,
  ): void {
    if (isHttpError(answer)) {
      const { status, message, retryAfter } = answer as Extract<
        Answer,
        { status: number }
      >;
      if (retryAfter) response.setHeader('retry-after', retryAfter());
      send(
        response,
        status,
        errorBody(provider, message ?? `Simulated HTTP ${status}.`),
      );
    } else if (answer.fault === 'disconnect') {
      response.destroy();
    } else if (answer.fault === 'cut-off') {
      response
        .writeHead(200, {
          'content-type': 'application/json',
          'content-length': 1_000,
        })
        .write('{"model": "simu', () => response.destroy());
    } else if (answer.fault === 'not-json') {
      response
        .writeHead(200, { 'content-type': 'text/html' })
        .end('<html><body>A page, not an answer</body></html>');
    }
    // a timeout gets no answer: the app closes the connection when it gives up
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response
    .writeHead(status, { 'content-type': 'application/json' })
    .end(JSON.stringify(body));
}
