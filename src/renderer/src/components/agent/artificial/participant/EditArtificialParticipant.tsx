// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useEffect, useState } from 'react';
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
import SaveButton from '@renderer/components/common/SaveButton';
import { AppDispatch } from '@renderer/store';
import { PromptLayer } from '@shared/quiet/promptLayers';
import log from 'electron-log/renderer';

import {
  editArtificialParticipant,
  fetchAgent,
  selectAgentById,
} from '../../AgentsSlice';

const EditArtificialParticipant = (): ReactElement => {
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
    await dispatch(
      editArtificialParticipant({
        id: agentId,
        name,
        description,
        modelInstructions,
      }),
    ).unwrap();
    navigate(`/agents/artificial/participants/${agentId}`);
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
      <Typography level="h2">{t('Edit Artificial Participant')}</Typography>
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
            'An internal description of this participant. It is not sent to the language model: use the Participant prompt for that.',
          )}
        </FormHelperText>
      </FormControl>
      <PromptField
        layer={PromptLayer.Participant}
        value={modelInstructions}
        onChange={setModelInstructions}
      />
      <SaveButton name={name} onSave={handleEditAgent} />
    </>
  );
};

export default EditArtificialParticipant;
