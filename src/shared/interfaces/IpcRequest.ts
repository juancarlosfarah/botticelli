// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only

export interface IpcRequest<T> {
  /** Where the answer goes: `handleRequest` names it if the sender has not. */
  responseChannel: string;

  params?: T;
}
