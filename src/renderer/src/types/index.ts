// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only

export type AgentProps = {
  id: string;
  type: 'bot' | 'user';
};

export type MessageProps = {
  id: string;
  content: string;
  timestamp: string;
  unread?: boolean;
  recordings?: string[];
  sender: AgentProps;
  attachment?: {
    fileName: string;
    type: string;
    size: string;
  };
};
