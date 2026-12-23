// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ChangeEvent,
  ReactElement,
  SyntheticEvent,
  useEffect,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';

import {
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Option,
  Select,
  Typography,
} from '@mui/joy';
import Input from '@mui/joy/Input';
import Textarea from '@mui/joy/Textarea';

import PromptField from '@renderer/components/common/PromptField';
import { AppDispatch } from '@renderer/store';
import InputType from '@shared/enums/InputType';
import { PromptLayer } from '@shared/quiet/promptLayers';
import log from 'electron-log/renderer';
import capitalize from 'lodash.capitalize';

import {
  editExchangeTemplate,
  fetchExchangeTemplate,
  selectExchangeTemplateById,
} from './ExchangeTemplatesSlice';
import TriggerConditionFields from './TriggerConditionFields';

export default function EditExchangeTemplate(): ReactElement {
  const { exchangeTemplateId } = useParams<{ exchangeTemplateId: string }>();
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const exchangeTemplate = useSelector((state) =>
    selectExchangeTemplateById(state, exchangeTemplateId),
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [cue, setCue] = useState('');
  const [
    participantInstructionsOnComplete,
    setParticipantInstructionsOnComplete,
  ] = useState('');
  const [inputType, setInputType] = useState<InputType>(InputType.Text);
  const [softLimit, setSoftLimit] = useState(0);
  const [timeLimit, setTimeLimit] = useState(0);
  const [hardLimit, setHardLimit] = useState(0);

  useEffect(() => {
    if (!exchangeTemplateId) return;
    log.debug('Fetching ExchangeTemplate with id:', exchangeTemplateId);
    dispatch(fetchExchangeTemplate({ id: exchangeTemplateId }));
  }, [dispatch, exchangeTemplateId]);

  // only once: somebody may be typing when a later answer arrives
  useEffect(() => {
    if (exchangeTemplate) {
      setName(exchangeTemplate.name || '');
      setDescription(exchangeTemplate.description || '');
      setInstructions(exchangeTemplate.instructions || '');
      setCue(exchangeTemplate.cue || '');
      setParticipantInstructionsOnComplete(
        exchangeTemplate.participantInstructionsOnComplete || '',
      );
      setInputType(exchangeTemplate.inputType || InputType.Text);
      setSoftLimit(exchangeTemplate.softLimit || 0);
      setTimeLimit(exchangeTemplate.timeLimit || 0);
      setHardLimit(exchangeTemplate.hardLimit || 0);
    }
  }, [exchangeTemplate?.id]);

  if (!exchangeTemplate || !exchangeTemplateId) {
    return <div>{t('Exchange Template Not Found')}</div>;
  }

  const handleEditExchangeTemplate = async (): Promise<void> => {
    if (!name.trim()) {
      log.error('Name is required');
      return;
    }
    try {
      await dispatch(
        editExchangeTemplate({
          id: exchangeTemplateId,
          name,
          description,
          instructions,
          cue,
          participantInstructionsOnComplete,
          inputType,
          softLimit,
          timeLimit,
          hardLimit,
        }),
      );
      navigate(`/exchanges/templates/${exchangeTemplateId}`);
    } catch (error) {
      log.error(`Error editing exchange template:`, error);
    }
  };

  return (
    <>
      <Button
        color="neutral"
        onClick={() => navigate(-1)}
        style={{ maxWidth: '50px', maxHeight: '50px' }}
      >
        {t('Back')}
      </Button>

      <Typography level="h2">{t('Edit Exchange Template')}</Typography>

      <FormControl>
        <FormLabel>{t('ID')}</FormLabel>
        <Input value={exchangeTemplateId} disabled />
      </FormControl>

      <FormControl>
        <FormLabel>{t('Name')}</FormLabel>
        <Input
          value={name}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.target.value)
          }
        />
        <FormHelperText>
          {t('This is the exchange template name.')}
        </FormHelperText>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Description')}</FormLabel>
        <Textarea
          value={description}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setDescription(event.target.value)
          }
        />
        <FormHelperText>
          {t('This is the exchange template description.')}
        </FormHelperText>
      </FormControl>

      <PromptField
        layer={PromptLayer.Exchange}
        value={instructions}
        onChange={setInstructions}
      />

      <FormControl>
        <FormLabel>{t('Cue')}</FormLabel>
        <Textarea
          value={cue}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setCue(event.target.value)
          }
        />
        <FormHelperText>
          {t('This is the cue that will be shown to the participant.')}
        </FormHelperText>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Input Type')}</FormLabel>
        <Select
          value={inputType}
          onChange={(_: SyntheticEvent | null, value: InputType | null): void =>
            setInputType(value ?? InputType.Text)
          }
        >
          {Object.values(InputType).map((type) => (
            <Option value={type} key={type}>
              {capitalize(type)}
            </Option>
          ))}
        </Select>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Instructions On Complete')}</FormLabel>
        <Textarea
          value={participantInstructionsOnComplete}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setParticipantInstructionsOnComplete(event.target.value)
          }
        />
        <FormHelperText>
          {t(
            'These are the instructions that are shown to the participant when the exchange has been marked as completed.',
          )}
        </FormHelperText>
      </FormControl>

      <TriggerConditionFields
        softLimit={softLimit}
        onSoftLimitChange={setSoftLimit}
        timeLimit={timeLimit}
        onTimeLimitChange={setTimeLimit}
        hardLimit={hardLimit}
        onHardLimitChange={setHardLimit}
      />

      <Typography level="body-sm">
        {t(
          'Changes apply to Experiments created from this template afterwards. Exchanges that already exist keep the settings they were created with.',
        )}
      </Typography>

      <Button onClick={handleEditExchangeTemplate}>{t('Save')}</Button>
    </>
  );
}
