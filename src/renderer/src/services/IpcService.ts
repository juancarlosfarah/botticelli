// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/renderer';

import { IpcRequest } from '../../../shared/interfaces/IpcRequest';
import { isRequestFailure } from '../../../shared/ipc';

// the number of the last request: the time of the request, or one more than
// the last number when two requests come in the same millisecond
let lastRequest = 0;

/** A number that no other request from this page has had. */
export const nextRequestNumber = (): number => {
  lastRequest = Math.max(lastRequest + 1, Date.now());
  return lastRequest;
};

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

    // each request gets its own reply channel: with the time alone, two
    // requests in the same millisecond would both take the first reply
    const responseChannel = `${channel}:response:${nextRequestNumber()}`;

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
