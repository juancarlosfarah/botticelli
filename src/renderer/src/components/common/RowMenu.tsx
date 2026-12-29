// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import {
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

type Props = {
  rowId: string;
  deleteHandler: (id: string) => Parameters<AppDispatch>[0];
  /** The form to change it, if there is one. */
  editPath?: string;
};
export default function RowMenu({
  rowId,
  deleteHandler,
  editPath,
}: Props): ReactElement {
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  // why it could not be deleted
  const [failure, setFailure] = useState<string>();
  const handleDelete = async (): Promise<void> => {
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
          <MenuItem color="danger" onClick={handleDelete}>
            {t('Delete')}
          </MenuItem>
        </Menu>
      </Dropdown>
      <Modal open={failure !== undefined} onClose={handleClose}>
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
