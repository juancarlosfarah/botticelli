// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { selectCurrentUser } from '@renderer/components/user/UsersSlice';
import { AppDispatch } from '@renderer/store.ts';

import InteractionList from './InteractionList.tsx';
import InteractionTable from './InteractionTable.tsx';
import { fetchInteractions } from './InteractionsSlice';

export default function Interactions(): JSX.Element {
  const dispatch = useDispatch<AppDispatch>();

  const currentUser = useSelector(selectCurrentUser);
  useEffect(() => {
    if (currentUser) {
      dispatch(fetchInteractions({ email: currentUser }));
    }
  }, [dispatch, currentUser]);

  return (
    <div>
      <InteractionTable />
      <InteractionList />
    </div>
  );
}
