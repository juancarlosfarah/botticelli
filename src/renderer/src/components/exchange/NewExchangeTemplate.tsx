// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ChangeEvent,
  FocusEvent,
  KeyboardEvent,
  MouseEvent,
  ReactElement,
  SyntheticEvent,
  useEffect,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import {
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Typography,
} from '@mui/joy';
import Box from '@mui/joy/Box';
import Chip from '@mui/joy/Chip';
import Input from '@mui/joy/Input';
import Option from '@mui/joy/Option';
import Select from '@mui/joy/Select';
import Textarea from '@mui/joy/Textarea';

import PromptField from '@renderer/components/common/PromptField';
import { selectCurrentUser } from '@renderer/components/user/UsersSlice';
import { AppDispatch } from '@renderer/store';
import InputType from '@shared/enums/InputType';
import { PromptLayer } from '@shared/quiet/promptLayers';
import capitalize from 'lodash.capitalize';
import isNull from 'lodash.isnull';

import { fetchAgents, selectAssistants } from '../agent/AgentsSlice';
import { fetchTriggers, selectTriggers } from '../trigger/TriggersSlice';
import { saveNewExchangeTemplate } from './ExchangeTemplatesSlice';
import TriggerConditionFields from './TriggerConditionFields';

const NewExchangeTemplate = (): ReactElement => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const assistants = useSelector(selectAssistants);
  const availableTriggers = useSelector(selectTriggers);
  // for string enums, Object.values outputs the right side of the value
  const inputTypes = Object.values(InputType);
  const currentUser = useSelector(selectCurrentUser);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [
    participantInstructionsOnComplete,
    setParticipantInstructionsOnComplete,
  ] = useState('');
  const [cue, setCue] = useState<string>('');
  const [assistant, setAssistant] = useState<string | null>(null);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [softLimit, setSoftLimit] = useState<number>(0);
  const [hardLimit, setHardLimit] = useState<number>(0);
  const [timeLimit, setTimeLimit] = useState<number>(0);
  const [inputType, setInputType] = useState<InputType>(InputType.Text);

  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    }
  }, [currentUser, navigate]);

  useEffect(() => {
    if (currentUser) {
      dispatch(fetchAgents({ email: currentUser }));
      dispatch(fetchTriggers({ email: currentUser }));
    }
  }, []);

  const handleNewExchangeTemplate = async (): Promise<void> => {
    const resultAction = await dispatch(
      saveNewExchangeTemplate({
        name,
        description,
        instructions,
        participantInstructionsOnComplete,
        assistant,
        triggers,
        cue,
        inputType,
        softLimit,
        hardLimit,
        timeLimit,
        email: currentUser,
      }),
    );

    // todo: handle error
    if (saveNewExchangeTemplate.fulfilled.match(resultAction)) {
      const exchangeTemplate = resultAction.payload;
      navigate(`/exchanges/templates/${exchangeTemplate.id}`);
    }
  };

  const handleChangeName = (event: ChangeEvent<HTMLInputElement>): void => {
    const name = event.target.value;
    setName(name);
  };

  const handleChangeDescription = (
    event: ChangeEvent<HTMLTextAreaElement>,
  ): void => {
    const value = event.target.value;
    setDescription(value);
  };

  const handleChangeParticipantInstructionsOnComplete = (
    event: ChangeEvent<HTMLTextAreaElement>,
  ): void => {
    const value = event.target.value;
    setParticipantInstructionsOnComplete(value);
  };

  const handleChangeCue = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    const value = event.target.value;
    setCue(value);
  };

  const handleChangeAssistant = (
    _: SyntheticEvent | null,
    newValue: string | null,
  ): void => {
    setAssistant(newValue);
  };

  const handleChangeInputType = (
    _: SyntheticEvent | null,
    newValue: InputType | null,
  ): void => {
    if (!isNull(newValue)) {
      setInputType(newValue);
    } else {
      setInputType(InputType.Text);
    }
  };

  const handleChangeTriggers = (
    _: MouseEvent | KeyboardEvent | FocusEvent | null,
    newValue: string[],
  ): void => {
    setTriggers(newValue);
  };

  return (
    <>
      <Button
        color="neutral"
        onClick={() => navigate('/exchanges/templates')}
        style={{
          maxWidth: '50px',
          maxHeight: '50px',
        }}
      >
        {t('Back')}
      </Button>
      <Typography level="h2">{t('New Exchange')}</Typography>
      <FormControl>
        <FormLabel>{t('Name')}</FormLabel>
        <Input value={name} onChange={handleChangeName} />
        <FormHelperText>
          {t('This is an internal name for this exchange template.')}
        </FormHelperText>
      </FormControl>

      <FormControl>
        <FormLabel>Description</FormLabel>
        <Textarea value={description} onChange={handleChangeDescription} />
        <FormHelperText>
          {t('This is an internal description for this exchange template.')}
        </FormHelperText>
      </FormControl>

      <PromptField
        layer={PromptLayer.Exchange}
        value={instructions}
        onChange={setInstructions}
      />

      <FormControl>
        <FormLabel>Cue</FormLabel>
        <Textarea value={cue} onChange={handleChangeCue} />
        <FormHelperText>
          This is the cue that will be shown to the participant.
        </FormHelperText>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Input Type')}</FormLabel>
        <Select value={inputType} onChange={handleChangeInputType}>
          {inputTypes.map((inputType) => (
            <Option value={inputType} key={inputType}>
              {capitalize(inputType)}
            </Option>
          ))}
        </Select>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Interviewer')}</FormLabel>
        <Select value={assistant} onChange={handleChangeAssistant}>
          {assistants.map((agent) => (
            <Option value={agent.id} key={agent.id}>
              {agent.name}
            </Option>
          ))}
        </Select>
      </FormControl>

      <FormControl>
        <FormLabel>{t('Instructions On Complete')}</FormLabel>
        <Textarea
          value={participantInstructionsOnComplete}
          onChange={handleChangeParticipantInstructionsOnComplete}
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
      >
        <FormControl>
          <FormLabel>
            {t('When a language model judges these criteria met')}
          </FormLabel>
          <Select
            multiple
            value={triggers}
            onChange={handleChangeTriggers}
            renderValue={(selected): ReactElement => (
              <Box sx={{ display: 'flex', gap: '0.25rem' }}>
                {selected.map((selectedOption) => (
                  <Chip
                    variant="soft"
                    color="primary"
                    key={selectedOption.value}
                  >
                    {selectedOption.label}
                  </Chip>
                ))}
              </Box>
            )}
            slotProps={{
              listbox: {
                sx: {
                  width: '100%',
                },
              },
            }}
          >
            {availableTriggers.map((trigger) => (
              <Option value={trigger.id} key={trigger.id}>
                {trigger.name}
              </Option>
            ))}
          </Select>
          <FormHelperText>
            {t(
              'Optional. After each participant reply, the evaluator of each selected criterion reads the conversation and answers Yes or No.',
            )}
          </FormHelperText>
        </FormControl>
      </TriggerConditionFields>

      <Button onClick={handleNewExchangeTemplate}>{t('Save')}</Button>
    </>
  );
};

export default NewExchangeTemplate;
