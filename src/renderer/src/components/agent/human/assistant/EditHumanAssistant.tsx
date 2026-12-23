// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useEffect, useState } from 'react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';

import {
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Typography,
} from '@mui/joy';
import Input from '@mui/joy/Input';
import Textarea from '@mui/joy/Textarea';

import { AppDispatch } from '@renderer/store';
import log from 'electron-log/renderer';

import {
  editHumanAssistant,
  fetchAgent,
  selectAgentById,
} from '../../AgentsSlice';

const EditHumanAssistant = (): ReactElement => {
  const { agentId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  if (!agentId) {
    return <div> {t('Invalid Agent ID')}</div>;
  }

  const agent = useSelector((state) => selectAgentById(state, agentId));
  const [name, setName] = useState(agent?.name || '');
  const [description, setDescription] = useState(agent?.description || '');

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
    const { type } = await dispatch(
      editHumanAssistant({
        id: agentId,
        description,
        name,
      }),
    );
    log.debug(type);

    // navigate back to the view page
    navigate(`/agents/human/assistants/${agentId}`);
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
      <Typography level="h2">{t('Edit Human Assistant')}</Typography>
      <FormControl>
        <FormControl>
          <FormLabel>{t('ID')}</FormLabel>
          <Input value={agentId} disabled />
        </FormControl>
        <FormControl>
          <FormLabel>{t('Name')}</FormLabel>
          <Input value={name} onChange={handleChangeName} />
          <FormHelperText>{t("This is the agent's name.")}</FormHelperText>
        </FormControl>
        <FormLabel>{t('Description')}</FormLabel>
        <Textarea value={description} onChange={handleChangeDescription} />
        <FormHelperText>
          {t(
            "This is this agent's description, which will be sent to the language model.",
          )}
        </FormHelperText>
      </FormControl>
      <Button onClick={handleEditAgent}>{t('Save')}</Button>
    </>
  );
};

export default EditHumanAssistant;
