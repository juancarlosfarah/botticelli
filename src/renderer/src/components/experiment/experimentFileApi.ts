// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ADD_EXPERIMENT_PARTICIPANTS_CHANNEL,
  EXPORT_EXPERIMENT_CHANNEL,
  IMPORT_EXPERIMENT_CHANNEL,
  LOAD_EXAMPLE_EXPERIMENT_CHANNEL,
} from '@shared/channels';
import {
  AddExperimentParticipantsParams,
  AddExperimentParticipantsResponse,
  ExportExperimentParams,
  ExportExperimentResponse,
  ImportExperimentParams,
  ImportExperimentResponse,
  LoadExampleExperimentParams,
} from '@shared/interfaces/ExperimentFile';

import { IpcService } from '../../services/IpcService';

// The main process shows the file dialogs and reads and writes the files.

export const exportExperiment = (
  params: ExportExperimentParams,
): Promise<ExportExperimentResponse> =>
  IpcService.send<ExportExperimentResponse, ExportExperimentParams>(
    EXPORT_EXPERIMENT_CHANNEL,
    { params },
  );

export const importExperiment = (
  params: ImportExperimentParams,
): Promise<ImportExperimentResponse> =>
  IpcService.send<ImportExperimentResponse, ImportExperimentParams>(
    IMPORT_EXPERIMENT_CHANNEL,
    { params },
  );

export const loadExampleExperiment = (
  params: LoadExampleExperimentParams,
): Promise<ImportExperimentResponse> =>
  IpcService.send<ImportExperimentResponse, LoadExampleExperimentParams>(
    LOAD_EXAMPLE_EXPERIMENT_CHANNEL,
    { params },
  );

export const addExperimentParticipants = (
  params: AddExperimentParticipantsParams,
): Promise<AddExperimentParticipantsResponse> =>
  IpcService.send<
    AddExperimentParticipantsResponse,
    AddExperimentParticipantsParams
  >(ADD_EXPERIMENT_PARTICIPANTS_CHANNEL, { params });
