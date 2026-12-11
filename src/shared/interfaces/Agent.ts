import AgentType from './AgentType';

type Agent = {
  id: string;
  type: AgentType;
  description: string;
  name: string;
  /** Participant prompt (QuIET prompt layer); used for participants only. */
  modelInstructions?: string;
  email: string;
};

export type PatchOneAgentParams = {
  id: string;
  name?: string;
  description?: string;
  modelInstructions?: string;
};

export default Agent;
