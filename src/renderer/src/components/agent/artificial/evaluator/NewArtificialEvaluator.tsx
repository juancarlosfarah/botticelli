// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import {
  Alert,
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Typography,
} from '@mui/joy';
import Input from '@mui/joy/Input';
import Textarea from '@mui/joy/Textarea';

import { selectCurrentUser } from '@renderer/components/user/UsersSlice';
import { AppDispatch } from '@renderer/store';
import { ModelSettings } from '@shared/llm/providers';
import log from 'electron-log/renderer';

import LanguageModelSection, {
  useStartingModelSettings,
} from '../../../llm/LanguageModelSection';
import { saveNewArtificialEvaluator } from '../../AgentsSlice';

const NewArtificialEvaluator = (): ReactElement => {
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const startingModel = useStartingModelSettings();
  const [model, setModel] = useState<ModelSettings>(startingModel);
  const [error, setError] = useState<string | null>(null);
  const currentUser = useSelector(selectCurrentUser);

  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    }
  }, [currentUser, navigate]);

  const handleNewAgent = async (): Promise<void> => {
    const result = await dispatch(
      saveNewArtificialEvaluator({
        description,
        name,
        email: currentUser,
        ...model,
      }),
    );
    if (saveNewArtificialEvaluator.rejected.match(result)) {
      setError(result.payload ?? t('The agent could not be saved.'));
      return;
    }
    log.debug(`saved agent ${result.payload.id}`);
    navigate(`/agents/artificial/evaluators/${result.payload.id}`);
  };

  const handleChangeDescription = (
    event: ChangeEvent<HTMLTextAreaElement>,
  ): void => {
    const value = event.target.value;
    setDescription(value);
  };

  const handleChangeName = (event: ChangeEvent<HTMLInputElement>): void => {
    const value = event.target.value;
    setName(value);
  };

  return (
    <>
      <Button
        color="neutral"
        onClick={() => navigate(-1)}
        style={{
          maxWidth: '50px',
          maxHeight: '50px',
        }}
      >
        {t('Back')}
      </Button>
      <Typography level="h2">{t('New Artificial Evaluator')}</Typography>
      <FormControl>
        <FormControl>
          <FormLabel>{t('Name')}</FormLabel>
          <Input value={name} onChange={handleChangeName} />
          <FormHelperText>{t("This is the agent's name.")}</FormHelperText>
        </FormControl>
        <FormLabel>Description</FormLabel>
        <Textarea value={description} onChange={handleChangeDescription} />
        <FormHelperText>
          {t(
            "This is this agent's description, which will be sent to the language model.",
          )}
        </FormHelperText>
      </FormControl>
      <LanguageModelSection value={model} onChange={setModel} />
      {error && (
        <Alert color="danger" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
      <Button onClick={handleNewAgent}>{t('Save')}</Button>
    </>
  );
};

export default NewArtificialEvaluator;
