// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Typography,
} from '@mui/joy';

/** Parses a form value as a non-negative whole number (empty or invalid → 0). */
export const toNonNegativeInt = (value: string): number => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

type NumberFieldProps = {
  label: string;
  help: string;
  value: number;
  onChange: (value: number) => void;
};

const NumberField = ({
  label,
  help,
  value,
  onChange,
}: NumberFieldProps): ReactElement => {
  const { t } = useTranslation();
  return (
    <FormControl>
      <FormLabel>{t(label)}</FormLabel>
      <Input
        slotProps={{ input: { type: 'number', step: 1, min: 0 } }}
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(toNonNegativeInt(event.target.value))
        }
      />
      <FormHelperText>{t(help)}</FormHelperText>
    </FormControl>
  );
};

type TriggerConditionFieldsProps = {
  /** Fire after this many participant replies (0 = off). */
  softLimit: number;
  onSoftLimitChange: (value: number) => void;
  /** Fire after this many seconds since the Exchange started (0 = off). */
  timeLimit: number;
  onTimeLimitChange: (value: number) => void;
  /** Hide the message box after this many participant replies (0 = no limit). */
  hardLimit: number;
  onHardLimitChange: (value: number) => void;
  /** Optional extra condition, e.g. the criteria judged by a language model. */
  children?: ReactNode;
};

/**
 * The conditions of an Exchange's Trigger (QuIET): a reply count, an elapsed
 * time and, optionally, criteria judged by a language model. The Trigger
 * fires on the first condition met; participants may keep replying after it.
 */
export default function TriggerConditionFields({
  softLimit,
  onSoftLimitChange,
  timeLimit,
  onTimeLimitChange,
  hardLimit,
  onHardLimitChange,
  children,
}: TriggerConditionFieldsProps): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <Typography level="title-md" sx={{ mt: 2 }}>
        {t('Trigger')}
      </Typography>
      <Typography level="body-sm">
        {t(
          'The Trigger marks this Exchange as complete as soon as any of its conditions is met. Participants can then keep replying or move on to the next Exchange. A condition set to zero is off.',
        )}
      </Typography>
      <NumberField
        label="After this many participant replies"
        help="Fires once the participant has sent this many messages in this Exchange (soft limit)."
        value={softLimit}
        onChange={onSoftLimitChange}
      />
      <NumberField
        label="After this many seconds"
        help="Fires once this much time has passed since the Exchange started."
        value={timeLimit}
        onChange={onTimeLimitChange}
      />
      {children}
      <NumberField
        label="Reply limit"
        help="Hides the message box once the participant has sent this many messages in this Exchange (hard limit). Zero means no limit."
        value={hardLimit}
        onChange={onHardLimitChange}
      />
    </>
  );
}
