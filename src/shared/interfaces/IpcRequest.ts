// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

export interface IpcRequest<T> {
  responseChannel?: string;

  params?: T;
}
