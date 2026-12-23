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

import { AppDispatch } from '../../store';

type Props = {
  rowId: string | number;
  // todo: proper type
  deleteHandler: Function;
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
  const [failure, setFailure] = useState<string | null>(null);
  const handleDelete = async (): Promise<void> => {
    const result = await dispatch(deleteHandler(rowId));
    if (isRejected(result)) {
      setFailure(result.error.message ?? '');
    }
  };
  const handleClose = (): void => setFailure(null);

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
          <MenuItem onClick={() => navigate(editPath)}>{t('Edit')}</MenuItem>
          <Divider />
          <MenuItem color="danger" onClick={handleDelete}>
            {t('Delete')}
          </MenuItem>
        </Menu>
      </Dropdown>
      <Modal open={failure !== null} onClose={handleClose}>
        <ModalDialog role="alertdialog">
          <DialogTitle>{t('Not deleted')}</DialogTitle>
          <DialogContent>{failure && t(failure)}</DialogContent>
          <DialogActions>
            <Button onClick={handleClose}>{t('Close')}</Button>
          </DialogActions>
        </ModalDialog>
      </Modal>
    </>
  );
}
