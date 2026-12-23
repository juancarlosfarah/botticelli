// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';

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

import { AppDispatch } from '@renderer/store';
import { ModelSettings } from '@shared/llm/providers';
import log from 'electron-log/renderer';

import LanguageModelSection, {
  modelSettingsOf,
} from '../../../llm/LanguageModelSection';
import {
  editArtificialEvaluator,
  fetchAgent,
  selectAgentById,
} from '../../AgentsSlice';

const EditArtificialEvaluator = (): ReactElement => {
  const { agentId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  if (!agentId) {
    return <div>{t('Invalid Agent ID')}</div>;
  }

  const agent = useSelector((state) => selectAgentById(state, agentId));
  const [name, setName] = useState(agent?.name || '');
  const [description, setDescription] = useState(agent?.description || '');
  const [model, setModel] = useState<ModelSettings>(modelSettingsOf(agent));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = { id: agentId };
    log.debug(`fetching agent ${agentId}`);
    dispatch(fetchAgent(query));
  }, [agentId]);

  // only once: somebody may be typing when a later answer arrives
  useEffect(() => {
    if (agent) {
      setName(agent.name);
      setDescription(agent.description);
      setModel(modelSettingsOf(agent));
    }
  }, [agent?.id]);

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

  const handleEditAgent = async (): Promise<void> => {
    const result = await dispatch(
      editArtificialEvaluator({
        id: agentId,
        description,
        name,
        ...model,
      }),
    );
    log.debug(result.type);
    if (editArtificialEvaluator.rejected.match(result)) {
      setError(result.payload ?? t('The agent could not be saved.'));
      return;
    }

    // navigate back to the view page
    navigate(`/agents/artificial/evaluators/${agentId}`);
  };

  if (!agent) {
    return <div>{t('Agent Not Found')}</div>;
  }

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
      <Typography level="h2">{t('Edit Artificial Evaluator')}</Typography>
      <FormControl>
        <FormLabel>{t('ID')}</FormLabel>
        <Input value={agentId} disabled />
      </FormControl>
      <FormControl>
        <FormLabel>{t('Name')}</FormLabel>
        <Input value={name} onChange={handleChangeName} />
        <FormHelperText>{t("This is the agent's name.")}</FormHelperText>
      </FormControl>
      <FormControl>
        <FormLabel>{t('Description')}</FormLabel>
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
      <Button onClick={handleEditAgent}>{t('Save')}</Button>
    </>
  );
};

export default EditArtificialEvaluator;
