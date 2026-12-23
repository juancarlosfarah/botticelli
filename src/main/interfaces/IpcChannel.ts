// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent } from 'electron';

import { IpcRequest } from '../../shared/interfaces/IpcRequest';

export interface IpcChannel {
  getName(): string;

  handle(event: IpcMainEvent, request: IpcRequest): void | Promise<void>;
}
