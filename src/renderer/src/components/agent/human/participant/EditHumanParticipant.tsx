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

import PromptField from '@renderer/components/common/PromptField';
import { AppDispatch } from '@renderer/store';
import { PromptLayer } from '@shared/quiet/promptLayers';
import log from 'electron-log/renderer';

import {
  editHumanParticipant,
  fetchAgent,
  selectAgentById,
} from '../../AgentsSlice';

const EditHumanParticipant = (): ReactElement => {
  const { agentId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  if (!agentId) {
    return <div> {t('Invalid Agent ID')}</div>;
  }

  const agent = useSelector((state) => selectAgentById(state, agentId));
  const [name, setName] = useState(agent?.name);
  const [description, setDescription] = useState(agent?.description);
  const [modelInstructions, setModelInstructions] = useState(
    agent?.modelInstructions || '',
  );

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
      setModelInstructions(agent.modelInstructions || '');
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
      editHumanParticipant({
        id: agentId,
        description,
        name,
        modelInstructions,
      }),
    );
    log.debug(type);

    // navigate back to the view page
    navigate(`/agents/human/participants/${agentId}`);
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
      <Typography level="h2">{t('Edit Human Participant')}</Typography>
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
            'An internal description of this participant. It is not sent to the language model: use the Participant prompt for that.',
          )}
        </FormHelperText>
      </FormControl>
      <PromptField
        layer={PromptLayer.Participant}
        value={modelInstructions}
        onChange={setModelInstructions}
      />
      <Button onClick={handleEditAgent}>{t('Save')}</Button>
    </>
  );
};

export default EditHumanParticipant;
