# Language models

Botticelli is model-agnostic. Each Interviewer and each Evaluator names a
provider, a model and optional sampling parameters, and every generated message
records what was used.

## Providers

| Provider          | API                                                                        | API key  |
| ----------------- | -------------------------------------------------------------------------- | -------- |
| OpenAI            | Chat Completions                                                           | Required |
| Anthropic         | Messages                                                                   | Required |
| Google Gemini     | `generateContent`                                                          | Required |
| OpenAI-compatible | Chat Completions at a base URL of your choice (Ollama, LM Studio, vLLM, …) | Optional |

The model is any ID the provider accepts. For a study that must be
reproducible, use a dated snapshot (for example `gpt-4o-2024-05-13`, the model
used in the case study) rather than an alias that the provider may repoint.

## Setting up

On first sign-in, Botticelli opens **Set up a language model**. You can come
back to it at any time from **Settings → Language model providers**.

1. Choose a provider (and, for an OpenAI-compatible server, its base URL, e.g.
   `http://localhost:11434/v1` for Ollama).
2. Paste an API key and click **Test connection**. Botticelli lists the
   provider's models, which costs nothing.
3. Choose the model new agents should start with and click **Save**.

Each Interviewer and Evaluator then has a **Language model** section where you
can change its provider, model, temperature, top-p and maximum output tokens.
Leave a parameter empty to use the provider's default; some recent models
accept no sampling parameters at all.

Agents created before providers could be chosen keep working as before: they
use OpenAI with `gpt-4o-2024-11-20`, the model that version had built in.

## How keys are kept

- Keys are encrypted with Electron's
  [`safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage),
  which uses the operating system's secure storage (Keychain on macOS, DPAPI on
  Windows, the desktop keyring on Linux), and saved in `credentials.json` in
  the app's user-data folder, readable by your user account only.
- A saved key never leaves the main process except in requests to its
  provider. The interface can save, test and remove a key, but cannot read it
  back. Keys are never written to the database, to exported experiment files or
  to logs, and log messages are scrubbed of anything that looks like a key.
- Each hosted provider has one key; each OpenAI-compatible server has its own,
  keyed by base URL.
- On Linux, keys can only be saved when a keyring (GNOME Keyring, KWallet) is
  running and unlocked. Without one, Chromium would fall back to a built-in
  key, which is not real encryption, so Botticelli refuses to save keys.

When running from source (`yarn dev`), the usual environment variables are
also read at run time if no key is saved: `OPENAI_API_KEY`,
`ANTHROPIC_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) and
`OPENAI_COMPATIBLE_API_KEY`. Packaged builds ignore them. Never pass a key
through a `VITE_`, `MAIN_VITE_` or `RENDERER_VITE_` variable: Vite copies those
into the build, and a test checks that the app reads none.

### Upgrading from an earlier version

Earlier versions had an "API key" field in Settings that was stored in plain
text in the database and in the interface's saved state, and builds could
contain a key passed at build time. Upgrading removes the stored copies, but
**revoke any key you entered there or used to build the app**, and save a new
one under **Settings → Language model providers**.

## What is recorded with each generated message

Every Question an Interviewer generates stores a generation record with:

- `provider`, `model`, and `responseModel` when the provider reports a
  different model (for example the snapshot behind an alias);
- `parameters`: the sampling fields actually sent, in the provider's own names
  (e.g. `max_completion_tokens` for OpenAI, `max_tokens` for Anthropic,
  `maxOutputTokens` for Gemini);
- `baseUrl` for OpenAI-compatible servers;
- the QuIET prompt layers in the order they were sent, the IDs of the messages
  that formed the history, and when the request was sent and answered;
- `notes` on anything changed to fit a provider's API (below).

API keys are never recorded.

## Differences between providers

Botticelli sends the same composed prompt to every provider, adapted only
where an API requires it, and records each adaptation in `notes`:

- **Opening turn.** Anthropic and Gemini require a conversation to start with a
  user turn, while a QuIET Exchange starts with the Interviewer's cue. For
  these providers Botticelli adds the user turn
  `(The participant has joined the conversation.)` before the cue.
- **Prompt layers** are sent as system messages to OpenAI and compatible
  servers, as `system` blocks to Anthropic and as the `systemInstruction` to
  Gemini, in the same order.
- **Output length.** Anthropic requires a maximum number of output tokens; when
  none is set, Botticelli sends 16,000.
- **Failures.** Rate limits, timeouts and server errors are retried twice with
  back-off; other errors (an invalid key, an unknown model, a refusal, an
  answer without text) are shown as they are. Botticelli never switches to
  another model on its own.
