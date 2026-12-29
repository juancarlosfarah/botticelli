// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { MouseEvent, ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import {
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Modal,
  ModalDialog,
} from '@mui/joy';
import Divider from '@mui/joy/Divider';
import Dropdown from '@mui/joy/Dropdown';
import IconButton from '@mui/joy/IconButton';
import Menu from '@mui/joy/Menu';
import MenuButton from '@mui/joy/MenuButton';
import MenuItem from '@mui/joy/MenuItem';

import { isRejected } from '@reduxjs/toolkit';

import { translateMessage } from '../../services/language';
import { AppDispatch } from '../../store';

/**
 * Of a double click, the second one was meant for what the first one closed.
 * In the dialog that has opened there, it does nothing.
 */
const ignoreSecondClick = (event: MouseEvent): void => {
  if (event.detail > 1) event.stopPropagation();
};

/**
 * All of a long name can be scrolled to. Together, the names take at most 30%
 * of the window, so that the rest of the question stays in view.
 */
const LONG_NAME = { overflow: 'auto', overflowWrap: 'anywhere' };

type Props = {
  rowId: string;
  name: string;
  /** Whose it is, if every participant has one of the same name. */
  participant?: string;
  /** What is deleted with it, if anything is: a sentence for the question. */
  alsoDeleted?: string;
  deleteHandler: (id: string) => Parameters<AppDispatch>[0];
  /** The form to change it, if there is one. */
  editPath?: string;
};
export default function RowMenu({
  rowId,
  name,
  participant,
  alsoDeleted,
  deleteHandler,
  editPath,
}: Props): ReactElement {
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isAsking, setIsAsking] = useState(false);
  // why it could not be deleted
  const [failure, setFailure] = useState<string>();
  const handleCancel = (): void => setIsAsking(false);
  const handleDelete = async (): Promise<void> => {
    setIsAsking(false);
    const result = await dispatch(deleteHandler(rowId));
    if (isRejected(result)) {
      setFailure(result.error.message);
    }
  };
  const handleClose = (): void => setFailure(undefined);

  return (
    <>
      <Dropdown>
        <MenuButton
          slots={{ root: IconButton }}
          slotProps={{
            root: { variant: 'plain', color: 'neutral', size: 'sm' },
          }}
        >
          <MoreHorizRoundedIcon />
        </MenuButton>
        <Menu size="sm" sx={{ minWidth: 140 }}>
          {editPath && (
            <MenuItem onClick={() => navigate(editPath)}>{t('Edit')}</MenuItem>
          )}
          {editPath && <Divider />}
          <MenuItem color="danger" onClick={() => setIsAsking(true)}>
            {t('Delete')}
          </MenuItem>
        </Menu>
      </Dropdown>
      <Modal
        open={isAsking}
        onClose={handleCancel}
        onClickCapture={ignoreSecondClick}
      >
        <ModalDialog role="alertdialog" maxWidth={520}>
          <DialogTitle
            sx={{ ...LONG_NAME, maxHeight: participant ? '15vh' : '30vh' }}
          >
            {t('Delete “{{name}}”?', { name: name || '—' })}
          </DialogTitle>
          <DialogContent>
            {participant && (
              <Box sx={{ ...LONG_NAME, maxHeight: '15vh' }}>
                {t('Participant: {{name}}', { name: participant })}
              </Box>
            )}
            {alsoDeleted} {t('This cannot be undone.')}
          </DialogContent>
          <DialogActions>
            <Button color="danger" onClick={handleDelete}>
              {t('Delete')}
            </Button>
            <Button
              variant="plain"
              color="neutral"
              autoFocus
              onClick={handleCancel}
            >
              {t('Cancel')}
            </Button>
          </DialogActions>
        </ModalDialog>
      </Modal>
      <Modal
        open={failure !== undefined}
        onClose={handleClose}
        onClickCapture={ignoreSecondClick}
      >
        <ModalDialog role="alertdialog">
          <DialogTitle>{t('Not deleted')}</DialogTitle>
          <DialogContent>{failure && translateMessage(failure)}</DialogContent>
          <DialogActions>
            <Button onClick={handleClose}>{t('Close')}</Button>
          </DialogActions>
        </ModalDialog>
      </Modal>
    </>
  );
}
