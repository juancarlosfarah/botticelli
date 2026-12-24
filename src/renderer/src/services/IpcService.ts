// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/renderer';

import { IpcRequest } from '../../../shared/interfaces/IpcRequest';
import { isRequestFailure } from '../../../shared/ipc';

export class IpcService {
  public static send<ResponseType, RequestType = ResponseType>(
    channel: string,
    { params }: Pick<IpcRequest<RequestType>, 'params'> = {},
  ): Promise<ResponseType> {
    // the preload script's bridge to the main process (src/preload)
    const ipcRenderer = window.electron?.ipcRenderer;
    if (!ipcRenderer) {
      throw new Error('The bridge to the main process is missing.');
    }

    const responseChannel = `${channel}:response:${new Date().getTime()}`;

    // returns a promise which will be resolved when the response has arrived,
    // or rejected with the reason why the request could not be carried out
    return new Promise((resolve, reject) => {
      ipcRenderer.once(responseChannel, (response) => {
        // responses can hold participants' messages: log the channel only
        log.debug(`Received response on ${responseChannel}`);
        if (isRequestFailure(response)) {
          reject(new Error(response.requestFailed));
        } else {
          resolve(response);
        }
      });

      ipcRenderer.send(channel, { params, responseChannel });
    });
  }
}
