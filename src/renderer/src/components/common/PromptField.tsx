// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { FormControl, FormHelperText, FormLabel, Textarea } from '@mui/joy';

import { PromptLayer } from '@shared/quiet/promptLayers';

const LAYER_LABELS: Record<PromptLayer, string> = {
  [PromptLayer.Interviewer]: 'Interviewer prompt',
  [PromptLayer.Experiment]: 'Experiment prompt',
  [PromptLayer.Participant]: 'Participant prompt',
  [PromptLayer.Interaction]: 'Interaction prompt',
  [PromptLayer.Exchange]: 'Exchange prompt',
};

const LAYER_HELP: Record<PromptLayer, string> = {
  [PromptLayer.Interviewer]:
    "Optional. Sent first, at every call to the language model: the Interviewer's identity, tone and constraints. Reusable across studies.",
  [PromptLayer.Experiment]:
    'Optional. Describes the experimental setting to the Interviewer (what participants have just done, why, and the role of the interview). Sent after the Interviewer prompt.',
  [PromptLayer.Participant]:
    'Optional. What the Interviewer knows about this participant (e.g. relevant background). Leave empty for an anonymous participant. Sent after the Experiment prompt.',
  [PromptLayer.Interaction]:
    "Optional. The Interviewer's conduct for the whole interview (type of interview, what to do and avoid, vocabulary not to introduce). Sent after the Participant prompt.",
  [PromptLayer.Exchange]:
    'Optional. The topic of this Exchange and how to probe it. Sent last, just before the conversation.',
};

type PromptFieldProps = {
  layer: PromptLayer;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/**
 * A text area for one of the five QuIET prompt layers, labelled with the
 * layer's name and where it sits in the composed prompt.
 */
export default function PromptField({
  layer,
  value,
  onChange,
  disabled = false,
}: PromptFieldProps): ReactElement {
  const { t } = useTranslation();
  return (
    <FormControl>
      <FormLabel>{t(LAYER_LABELS[layer])}</FormLabel>
      <Textarea
        minRows={3}
        value={value}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
          onChange(event.target.value)
        }
      />
      <FormHelperText>{t(LAYER_HELP[layer])}</FormHelperText>
    </FormControl>
  );
}
