// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import LoadedPage from '../common/LoadedPage';
import InteractionList from './InteractionList.tsx';
import InteractionTable from './InteractionTable.tsx';
import { fetchInteractions } from './InteractionsSlice';

export default function Interactions(): JSX.Element {
  return (
    <LoadedPage load={fetchInteractions}>
      <InteractionTable />
      <InteractionList />
    </LoadedPage>
  );
}
