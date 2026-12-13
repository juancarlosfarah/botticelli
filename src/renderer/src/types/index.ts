// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

export type UserProps = {
  name: string;
  username: string;
  avatar: string;
  online: boolean;
};

export type AgentProps = {
  id: string;
  type: 'bot' | 'user';
};

export type MessageProps = {
  id: string;
  content: string;
  timestamp: string;
  unread?: boolean;
  audioBlobs?: Blob[];
  sender: AgentProps;
  attachment?: {
    fileName: string;
    type: string;
    size: string;
  };
};

export type ChatProps = {
  id: string;
  sender: UserProps;
  messages: MessageProps[];
};
