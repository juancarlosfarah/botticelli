// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import LoadedPage from '../common/LoadedPage';
import ExchangeTable from './ExchangeTable.tsx';
import { fetchExchanges } from './ExchangesSlice';

export default function Exchanges(): JSX.Element {
  return (
    <LoadedPage load={fetchExchanges}>
      <ExchangeTable />
    </LoadedPage>
  );
}
