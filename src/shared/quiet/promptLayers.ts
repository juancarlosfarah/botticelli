// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Prompt layers of the QuIET model (Question, Interaction, Exchange, Trigger).
 *
 * Each Interviewer is driven by up to five system-message prompt layers. At
 * every call to the language model, the configured layers are prepended to the
 * conversation history in a fixed order, from the most general (Interviewer)
 * to the most specific (the Exchange that is currently active). All layers are
 * optional: blank layers are skipped and the order of the others is preserved.
 *
 * | Layer       | Configured on                         | Scope of reuse                    |
 * |-------------|---------------------------------------|-----------------------------------|
 * | Interviewer | Artificial assistant (Interviewer)    | across studies                    |
 * | Experiment  | Experiment                            | across Interactions of a study    |
 * | Participant | Participant (human or artificial)     | per Participant                   |
 * | Interaction | Interaction template / instance       | across Exchanges of an Interaction|
 * | Exchange    | Exchange template / instance          | per Exchange                      |
 */
export enum PromptLayer {
  Interviewer = 'interviewer',
  Experiment = 'experiment',
  Participant = 'participant',
  Interaction = 'interaction',
  Exchange = 'exchange',
}

/** The fixed order in which layers are prepended to the conversation history. */
export const PROMPT_LAYER_ORDER: readonly PromptLayer[] = Object.freeze([
  PromptLayer.Interviewer,
  PromptLayer.Experiment,
  PromptLayer.Participant,
  PromptLayer.Interaction,
  PromptLayer.Exchange,
]);

/** The text of each layer; a missing, empty or whitespace-only layer is omitted. */
export type PromptLayers = Partial<
  Record<PromptLayer, string | null | undefined>
>;

export type ChatRole = 'system' | 'user' | 'assistant';

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type ComposedLayer = {
  layer: PromptLayer;
  content: string;
};

/**
 * Returns the configured layers in the fixed QuIET order, skipping blank ones.
 * The text of a layer is passed on verbatim (it is not trimmed).
 */
export function orderedLayers(layers: PromptLayers): ComposedLayer[] {
  return PROMPT_LAYER_ORDER.flatMap((layer) => {
    const content = layers[layer];
    if (typeof content !== 'string' || content.trim() === '') {
      return [];
    }
    return [{ layer, content }];
  });
}

/**
 * Builds the list of messages sent to the language model: one system message
 * per configured layer, in the fixed order, followed by the conversation
 * history of the active Exchange.
 */
export function composeMessages(
  layers: PromptLayers,
  history: ChatMessage[],
): ChatMessage[] {
  const system: ChatMessage[] = orderedLayers(layers).map(({ content }) => ({
    role: 'system',
    content,
  }));
  return [...system, ...history];
}
