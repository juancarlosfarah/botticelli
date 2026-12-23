// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useEffect, useState } from 'react';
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
import Input from '@mui/joy/Input';
import Textarea from '@mui/joy/Textarea';

import PromptField from '@renderer/components/common/PromptField';
import SaveButton from '@renderer/components/common/SaveButton';
import { selectCurrentUser } from '@renderer/components/user/UsersSlice';
import { AppDispatch } from '@renderer/store';
import { PromptLayer } from '@shared/quiet/promptLayers';

import { saveNewArtificialParticipant } from '../../AgentsSlice';

const NewArtificialParticipant = (): ReactElement => {
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [modelInstructions, setModelInstructions] = useState('');

  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    }
  }, [currentUser, navigate]);

  const handleNewAgent = async (): Promise<void> => {
    const { id } = await dispatch(
      saveNewArtificialParticipant({
        name,
        description,
        email: currentUser,
        modelInstructions,
      }),
    ).unwrap();
    navigate(`/agents/artificial/participants/${id}`);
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
      <Typography level="h2">{t('New Artificial Participant')}</Typography>
      <FormControl>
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
      <SaveButton name={name} onSave={handleNewAgent} />
    </>
  );
};

export default NewArtificialParticipant;
