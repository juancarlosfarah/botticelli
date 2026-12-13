// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import ExchangeTemplate from './ExchangeTemplate';
import InteractionTemplate from './InteractionTemplate';

type InteractionTemplateExchangeTemplate = {
  id: string;
  order: number;
  exchangeTemplate: ExchangeTemplate;
  interactionTemplate: InteractionTemplate;
  email?: string;
};

export default InteractionTemplateExchangeTemplate;
