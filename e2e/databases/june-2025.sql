-- SPDX-FileCopyrightText: 2026 the authors
-- SPDX-License-Identifier: AGPL-3.0-only
-- A database of June 2025, the last version with an API key in its settings.
-- The tables are those that the entities of commit 9b33268 make. The rows are
-- invented, and written as that version wrote them: one participant has
-- finished the interview, the other one is in the middle of it.
PRAGMA foreign_keys = OFF;
BEGIN;
CREATE TABLE "experiment" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT ('')
);
CREATE TABLE "simulation" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE "agent" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "type" varchar NOT NULL,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX "IDX_a8d25ae1ba6a2b022ff6a39b98" ON "agent" ("type");
CREATE TABLE "setting" (
  "id" varchar PRIMARY KEY NOT NULL,
  "modelProvider" text NOT NULL DEFAULT ('OpenAI'),
  "model" text NOT NULL DEFAULT ('gpt-4o-2024-11-20'),
  "apiKey" varchar NOT NULL DEFAULT (''),
  "email" text NOT NULL DEFAULT (''),
  "language" text NOT NULL DEFAULT ('en'),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  CONSTRAINT "UQ_f5973b54bda2d866f9af7204744" UNIQUE ("email")
);
CREATE TABLE "trigger" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "criteria" varchar NOT NULL,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "evaluatorId" varchar,
  CONSTRAINT "FK_3b606e07f75eb4da275b0b15ee6" FOREIGN KEY ("evaluatorId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "exchange_template" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "instructions" varchar NOT NULL DEFAULT (''),
  "participantInstructionsOnComplete" varchar NOT NULL DEFAULT (''),
  "participantInstructionsOnHardComplete" varchar NOT NULL DEFAULT (''),
  "cue" varchar NOT NULL DEFAULT (''),
  "inputType" text NOT NULL DEFAULT ('text'),
  "softLimit" integer NOT NULL DEFAULT (0),
  "hardLimit" integer NOT NULL DEFAULT (0),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "assistantId" varchar,
  CONSTRAINT "FK_16a526de1c69127d001d3f1f86c" FOREIGN KEY ("assistantId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "interaction_template_exchange_template" (
  "id" varchar PRIMARY KEY NOT NULL,
  "order" integer NOT NULL DEFAULT (0),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "interactionTemplateId" varchar,
  "exchangeTemplateId" varchar,
  CONSTRAINT "FK_19a3b6b8c12e0daf972b99bc37d" FOREIGN KEY ("interactionTemplateId") REFERENCES "interaction_template" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_b37650ea8452b28176af795f057" FOREIGN KEY ("exchangeTemplateId") REFERENCES "exchange_template" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "interaction_template" (
  "id" varchar PRIMARY KEY NOT NULL,
  "name" varchar NOT NULL DEFAULT (''),
  "email" text NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "modelInstructions" varchar NOT NULL DEFAULT (''),
  "participantInstructions" varchar NOT NULL DEFAULT (''),
  "participantInstructionsOnComplete" varchar NOT NULL DEFAULT (''),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "participantId" varchar,
  CONSTRAINT "FK_ca07bb4de3b544248922f083e06" FOREIGN KEY ("participantId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "experiment_interaction_template" (
  "id" varchar PRIMARY KEY NOT NULL,
  "order" integer NOT NULL DEFAULT (0),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "experimentId" varchar,
  "interactionTemplateId" varchar,
  CONSTRAINT "FK_7fac45394c3a6a6a5a593bd0a3c" FOREIGN KEY ("experimentId") REFERENCES "experiment" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_e3f9bc87a7760de287eb389aa48" FOREIGN KEY ("interactionTemplateId") REFERENCES "interaction_template" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "simulation_interaction_template" (
  "id" varchar PRIMARY KEY NOT NULL,
  "order" integer NOT NULL DEFAULT (0),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "simulationId" varchar,
  "interactionTemplateId" varchar,
  CONSTRAINT "FK_547b6aecc78aeba3ab51a0769d6" FOREIGN KEY ("simulationId") REFERENCES "simulation" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_d9ff833f5912da5ffc7a878481a" FOREIGN KEY ("interactionTemplateId") REFERENCES "interaction_template" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "interaction" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "modelInstructions" varchar NOT NULL DEFAULT (''),
  "participantInstructions" varchar NOT NULL DEFAULT (''),
  "participantInstructionsOnComplete" varchar NOT NULL DEFAULT (''),
  "started" boolean NOT NULL DEFAULT (0),
  "completed" boolean NOT NULL DEFAULT (0),
  "order" integer NOT NULL DEFAULT (0),
  "currentExchange" varchar,
  "startedAt" datetime,
  "completedAt" datetime,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "participantId" varchar,
  "experimentId" varchar,
  "simulationId" varchar,
  "templateId" varchar,
  CONSTRAINT "FK_99961753cb14c2b1cbe8e2a8146" FOREIGN KEY ("participantId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "FK_e0408d542aa2fd0ac6dd52ab5dd" FOREIGN KEY ("experimentId") REFERENCES "experiment" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_b877b320017d193fbdaad97ee98" FOREIGN KEY ("simulationId") REFERENCES "simulation" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_5b628f5e41ba3d75ab37112e8a3" FOREIGN KEY ("templateId") REFERENCES "interaction_template" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "exchange" (
  "id" varchar PRIMARY KEY NOT NULL,
  "email" text NOT NULL DEFAULT (''),
  "name" varchar NOT NULL DEFAULT (''),
  "description" varchar NOT NULL DEFAULT (''),
  "instructions" varchar NOT NULL DEFAULT (''),
  "cue" varchar NOT NULL DEFAULT (''),
  "inputType" text NOT NULL DEFAULT ('text'),
  "softLimit" integer NOT NULL DEFAULT (0),
  "hardLimit" integer NOT NULL DEFAULT (0),
  "order" integer DEFAULT (0),
  "completed" boolean NOT NULL DEFAULT (0),
  "started" boolean NOT NULL DEFAULT (0),
  "dismissed" boolean NOT NULL DEFAULT (0),
  "next" varchar,
  "participantInstructionsOnComplete" varchar NOT NULL DEFAULT (''),
  "participantInstructionsOnHardComplete" varchar NOT NULL DEFAULT (''),
  "startedAt" datetime,
  "completedAt" datetime,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "dismissedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "interactionId" varchar,
  "assistantId" varchar,
  "templateId" varchar,
  CONSTRAINT "FK_a9afdd11c15ac6a3ecb144feda5" FOREIGN KEY ("interactionId") REFERENCES "interaction" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_17548f2f425cd59e88004e8825d" FOREIGN KEY ("assistantId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "FK_e74c4b9d852eb403ba0d97d1330" FOREIGN KEY ("templateId") REFERENCES "exchange_template" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "audio" (
  "id" varchar PRIMARY KEY NOT NULL,
  "transcription" varchar NOT NULL,
  "blobPath" varchar NOT NULL,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "exchangeId" varchar,
  "messageId" varchar,
  CONSTRAINT "FK_2fa68638e5598a37e9e792bfddc" FOREIGN KEY ("exchangeId") REFERENCES "exchange" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_e41d20983c84b76cf3dcf60736b" FOREIGN KEY ("messageId") REFERENCES "message" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "event" (
  "id" varchar PRIMARY KEY NOT NULL,
  "type" varchar NOT NULL,
  "timestamp" integer NOT NULL,
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "key" varchar DEFAULT (''),
  "messageId" varchar,
  CONSTRAINT "FK_988c4be11c8608739e2944248cc" FOREIGN KEY ("messageId") REFERENCES "message" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX "IDX_b8c3aeeac35ace9d387fb5e142" ON "event" ("type");
CREATE TABLE "message" (
  "id" varchar PRIMARY KEY NOT NULL,
  "content" varchar NOT NULL DEFAULT (''),
  "inputType" text NOT NULL DEFAULT ('text'),
  "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
  "updatedAt" datetime NOT NULL DEFAULT (datetime('now')),
  "exchangeId" varchar NOT NULL,
  "senderId" varchar,
  CONSTRAINT "FK_e8f560049edd5fcd8c61d1498cc" FOREIGN KEY ("exchangeId") REFERENCES "exchange" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "FK_bc096b4e18b1f9508197cd98066" FOREIGN KEY ("senderId") REFERENCES "agent" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE TABLE "exchange_template_triggers_trigger" (
  "exchangeTemplateId" varchar NOT NULL,
  "triggerId" varchar NOT NULL,
  CONSTRAINT "FK_3f2cdff90c163597938bd00ffe8" FOREIGN KEY ("exchangeTemplateId") REFERENCES "exchange_template" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FK_1130bb13ef073d95f41b3c7fe40" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("exchangeTemplateId", "triggerId")
);
CREATE INDEX "IDX_3f2cdff90c163597938bd00ffe" ON "exchange_template_triggers_trigger" ("exchangeTemplateId");
CREATE INDEX "IDX_1130bb13ef073d95f41b3c7fe4" ON "exchange_template_triggers_trigger" ("triggerId");
CREATE TABLE "experiment_participants_agent" (
  "experimentId" varchar NOT NULL,
  "agentId" varchar NOT NULL,
  CONSTRAINT "FK_95212933c86ab7ce09389128203" FOREIGN KEY ("experimentId") REFERENCES "experiment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FK_ebd2f7a0068716afc531910a2e1" FOREIGN KEY ("agentId") REFERENCES "agent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("experimentId", "agentId")
);
CREATE INDEX "IDX_95212933c86ab7ce0938912820" ON "experiment_participants_agent" ("experimentId");
CREATE INDEX "IDX_ebd2f7a0068716afc531910a2e" ON "experiment_participants_agent" ("agentId");
CREATE TABLE "simulation_participants_agent" (
  "simulationId" varchar NOT NULL,
  "agentId" varchar NOT NULL,
  CONSTRAINT "FK_985e3ed3030aaf6f7aa323132da" FOREIGN KEY ("simulationId") REFERENCES "simulation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FK_df33306d91226b5998066ae05af" FOREIGN KEY ("agentId") REFERENCES "agent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("simulationId", "agentId")
);
CREATE INDEX "IDX_985e3ed3030aaf6f7aa323132d" ON "simulation_participants_agent" ("simulationId");
CREATE INDEX "IDX_df33306d91226b5998066ae05a" ON "simulation_participants_agent" ("agentId");
CREATE TABLE "exchange_triggers_trigger" (
  "exchangeId" varchar NOT NULL,
  "triggerId" varchar NOT NULL,
  CONSTRAINT "FK_cd80178b715f9794d94ac0caa32" FOREIGN KEY ("exchangeId") REFERENCES "exchange" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FK_8ae4406bfaf44245f32912d8d82" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("exchangeId", "triggerId")
);
CREATE INDEX "IDX_cd80178b715f9794d94ac0caa3" ON "exchange_triggers_trigger" ("exchangeId");
CREATE INDEX "IDX_8ae4406bfaf44245f32912d8d8" ON "exchange_triggers_trigger" ("triggerId");
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000001', 'Lou', 'You are a friendly interviewer.', 'ArtificialAssistant', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000002', 'Judge', 'You decide whether something was said.', 'ArtificialEvaluator', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000003', 'Robin Example', 'Likes lakes.', 'HumanParticipant', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000004', 'Kim Example', '', 'HumanParticipant', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000005', 'Sam Simulated', 'Knows every bird.', 'ArtificialParticipant', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "agent" ("id", "name", "description", "type", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000006', 'Alex Example', 'Opens the door.', 'HumanAssistant', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "trigger" ("id", "name", "description", "criteria", "evaluatorId", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000011', 'A bird', '', 'The participant names a bird.', '00000000-0000-4000-8000-000000000002', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange_template" ("id", "assistantId", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000001', 'The walk', 'About the way there.', 'Ask about the walk.', 'What did you see on your walk?', 'text', 2, 3, 'Thank you for the walk.', 'That was enough about the walk.', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange_template" ("id", "assistantId", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000001', 'The lake', '', 'Ask about the lake.', 'What was the lake like?', 'text', 0, 0, 'Thank you for the lake.', '', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange_template" ("id", "assistantId", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000001', 'The weather', '', '', 'How strongly did you feel the wind?', 'scale', 1, 1, 'Thank you.', '', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange_template_triggers_trigger" ("exchangeTemplateId", "triggerId")
  VALUES ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000011');
INSERT INTO "interaction_template" ("id", "name", "description", "modelInstructions", "participantInstructions", "participantInstructionsOnComplete", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000031', 'An interview', 'About one walk.', 'Keep to the walk.', 'Please answer **in your own words**.', 'You have finished.', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "interaction_template_exchange_template" ("id", "order", "interactionTemplateId", "exchangeTemplateId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000051', 0, '00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000021', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "interaction_template_exchange_template" ("id", "order", "interactionTemplateId", "exchangeTemplateId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000052', 1, '00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000022', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "interaction_template_exchange_template" ("id", "order", "interactionTemplateId", "exchangeTemplateId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000053', 2, '00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000023', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "experiment" ("id", "name", "description", "email")
  VALUES ('00000000-0000-4000-8000-000000000041', 'A walk around the lake', 'They walk alone.', 'researcher@example.org');
INSERT INTO "experiment_interaction_template" ("id", "order", "experimentId", "interactionTemplateId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000061', 0, '00000000-0000-4000-8000-000000000041', '00000000-0000-4000-8000-000000000031', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "experiment_participants_agent" ("experimentId", "agentId")
  VALUES ('00000000-0000-4000-8000-000000000041', '00000000-0000-4000-8000-000000000003');
INSERT INTO "experiment_participants_agent" ("experimentId", "agentId")
  VALUES ('00000000-0000-4000-8000-000000000041', '00000000-0000-4000-8000-000000000004');
INSERT INTO "simulation" ("id", "name", "description", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000042', 'A trial run', 'Nobody took part.', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "simulation_participants_agent" ("simulationId", "agentId")
  VALUES ('00000000-0000-4000-8000-000000000042', '00000000-0000-4000-8000-000000000005');
INSERT INTO "simulation_interaction_template" ("id", "order", "simulationId", "interactionTemplateId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000071', 0, '00000000-0000-4000-8000-000000000042', '00000000-0000-4000-8000-000000000031', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "interaction" ("id", "name", "description", "modelInstructions", "participantInstructions", "participantInstructionsOnComplete", "started", "completed", "startedAt", "completedAt", "currentExchange", "updatedAt", "order", "participantId", "experimentId", "simulationId", "templateId", "createdAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000100', 'An interview', 'About one walk.', 'Keep to the walk.', 'Please answer **in your own words**.', 'You have finished.', 1, 1, '2025-06-30 09:00:00.120', '2025-06-30 09:12:30.450', NULL, '2025-06-30 09:12:30', 0, '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000041', NULL, '00000000-0000-4000-8000-000000000031', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000103', 'The weather', '', '', 'How strongly did you feel the wind?', 'scale', 1, 1, 'Thank you.', '', 2, NULL, '00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 1, 1, 1, '2025-06-30 09:09:01.000', '2025-06-30 09:12:10.000', '2025-06-30 09:12:30.440', '2025-06-30 09:12:30.440', 'researcher@example.org');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000102', 'The lake', '', 'Ask about the lake.', 'What was the lake like?', 'text', 0, 0, 'Thank you for the lake.', '', 1, '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 1, 1, 1, '2025-06-30 09:04:11.500', '2025-06-30 09:08:40.900', '2025-06-30 09:09:00.330', '2025-06-30 09:09:00.330', 'researcher@example.org');
INSERT INTO "exchange_triggers_trigger" ("exchangeId", "triggerId")
  VALUES ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000011');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000101', 'The walk', 'About the way there.', 'Ask about the walk.', 'What did you see on your walk?', 'text', 2, 3, 'Thank you for the walk.', 'That was enough about the walk.', 0, '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 1, 1, 1, '2025-06-30 09:00:04.310', '2025-06-30 09:03:00.700', '2025-06-30 09:04:10.020', '2025-06-30 09:04:10.020', 'researcher@example.org');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000110', 'How strongly did you feel the wind?', 'text', '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000111', 'What was the lake like?', 'text', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000112', 'What did you see on your walk?', 'text', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000113', 'a heron', 'text', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000003', '2025-06-30 09:01:12', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000901', 'KeyPressEvent', 65210.4, 'a', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000902', 'KeyPressEvent', 65371.9, ' ', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000903', 'KeyPressEvent', 65533.4, 'h', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000904', 'KeyPressEvent', 65694.9, 'e', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000905', 'KeyPressEvent', 65856.4, 'r', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000906', 'KeyPressEvent', 66017.9, 'o', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000907', 'KeyPressEvent', 66179.4, 'n', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000908', 'KeyPressEvent', 66340.9, 'Enter', '00000000-0000-4000-8000-000000000113', '2025-06-30 09:01:12');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000114', 'Where was the heron?', 'text', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', '2025-06-30 09:01:12', '2025-06-30 09:01:12');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000115', 'by the reeds', 'text', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000003', '2025-06-30 09:03:00', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000909', 'KeyPressEvent', 170400, 'b', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000910', 'KeyPressEvent', 170561.5, 'y', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000911', 'KeyPressEvent', 170723, ' ', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000912', 'KeyPressEvent', 170884.5, 't', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000913', 'KeyPressEvent', 171046, 'h', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000914', 'KeyPressEvent', 171207.5, 'e', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000915', 'KeyPressEvent', 171369, ' ', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000916', 'KeyPressEvent', 171530.5, 'r', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000917', 'KeyPressEvent', 171692, 'e', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000918', 'KeyPressEvent', 171853.5, 'e', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000919', 'KeyPressEvent', 172015, 'd', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000920', 'KeyPressEvent', 172176.5, 's', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000921', 'KeyPressEvent', 172338, 'Enter', '00000000-0000-4000-8000-000000000115', '2025-06-30 09:03:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000116', 'What was it doing?', 'text', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', '2025-06-30 09:03:03', '2025-06-30 09:03:03');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000117', 'cold and grey', 'text', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000003', '2025-06-30 09:06:00', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000922', 'KeyPressEvent', 351200.3, 'c', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000923', 'KeyPressEvent', 351361.8, 'o', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000924', 'KeyPressEvent', 351523.3, 'l', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000925', 'KeyPressEvent', 351684.8, 'd', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000926', 'KeyPressEvent', 351846.3, ' ', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000927', 'KeyPressEvent', 352007.8, 'a', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000928', 'KeyPressEvent', 352169.3, 'n', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000929', 'KeyPressEvent', 352330.8, 'd', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000930', 'KeyPressEvent', 352492.3, ' ', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000931', 'KeyPressEvent', 352653.8, 'g', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000932', 'KeyPressEvent', 352815.3, 'r', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000933', 'KeyPressEvent', 352976.8, 'e', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000934', 'KeyPressEvent', 353138.3, 'y', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000935', 'KeyPressEvent', 353299.8, 'Enter', '00000000-0000-4000-8000-000000000117', '2025-06-30 09:06:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000118', 'What else was there?', 'text', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', '2025-06-30 09:06:04', '2025-06-30 09:06:04');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000119', 'two ducks', 'text', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000003', '2025-06-30 09:08:38', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000936', 'KeyPressEvent', 509000.7, 't', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000937', 'KeyPressEvent', 509162.2, 'w', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000938', 'KeyPressEvent', 509323.7, 'o', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000939', 'KeyPressEvent', 509485.2, ' ', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000940', 'KeyPressEvent', 509646.7, 'd', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000941', 'KeyPressEvent', 509808.2, 'u', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000942', 'KeyPressEvent', 509969.7, 'c', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000943', 'KeyPressEvent', 510131.2, 'k', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000944', 'KeyPressEvent', 510292.7, 's', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000945', 'KeyPressEvent', 510454.2, 'Enter', '00000000-0000-4000-8000-000000000119', '2025-06-30 09:08:38');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000120', 'Were they alone?', 'text', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', '2025-06-30 09:08:40', '2025-06-30 09:08:40');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000121', '5', 'scale', '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000003', '2025-06-30 09:12:10', '2025-06-30 09:12:10');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000946', 'KeyPressEvent', 720300.2, '3', '00000000-0000-4000-8000-000000000121', '2025-06-30 09:12:10');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000947', 'KeyPressEvent', 721200.2, '5', '00000000-0000-4000-8000-000000000121', '2025-06-30 09:12:10');
INSERT INTO "interaction" ("id", "name", "description", "modelInstructions", "participantInstructions", "participantInstructionsOnComplete", "started", "completed", "startedAt", "completedAt", "currentExchange", "updatedAt", "order", "participantId", "experimentId", "simulationId", "templateId", "createdAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000200', 'An interview', 'About one walk.', 'Keep to the walk.', 'Please answer **in your own words**.', 'You have finished.', 1, 0, '2025-06-30 10:00:00.200', NULL, '00000000-0000-4000-8000-000000000202', '2025-06-30 10:05:00', 0, '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000041', NULL, '00000000-0000-4000-8000-000000000031', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000203', 'The weather', '', '', 'How strongly did you feel the wind?', 'scale', 1, 1, 'Thank you.', '', 2, NULL, '00000000-0000-4000-8000-000000000200', '00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 0, 0, 0, NULL, NULL, '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000202', 'The lake', '', 'Ask about the lake.', 'What was the lake like?', 'text', 0, 0, 'Thank you for the lake.', '', 1, '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000200', '00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 1, 0, 0, '2025-06-30 10:05:01.000', NULL, '2025-06-30 10:05:01.000', '2025-06-30 10:05:01.000', 'researcher@example.org');
INSERT INTO "exchange_triggers_trigger" ("exchangeId", "triggerId")
  VALUES ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000011');
INSERT INTO "exchange" ("id", "name", "description", "instructions", "cue", "inputType", "softLimit", "hardLimit", "participantInstructionsOnComplete", "participantInstructionsOnHardComplete", "order", "next", "interactionId", "templateId", "assistantId", "createdAt", "started", "completed", "dismissed", "startedAt", "completedAt", "dismissedAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000201', 'The walk', 'About the way there.', 'Ask about the walk.', 'What did you see on your walk?', 'text', 2, 3, 'Thank you for the walk.', 'That was enough about the walk.', 0, '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000200', '00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', 1, 1, 1, '2025-06-30 10:00:05.000', '2025-06-30 10:04:00.000', '2025-06-30 10:05:00.100', '2025-06-30 10:05:00.100', 'researcher@example.org');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000210', 'How strongly did you feel the wind?', 'text', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000211', 'What was the lake like?', 'text', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000212', 'What did you see on your walk?', 'text', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000213', 'nothing much', 'text', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000004', '2025-06-30 10:02:00', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000948', 'KeyPressEvent', 110000.5, 'n', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000949', 'KeyPressEvent', 110162, 'o', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000950', 'KeyPressEvent', 110323.5, 't', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000951', 'KeyPressEvent', 110485, 'h', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000952', 'KeyPressEvent', 110646.5, 'i', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000953', 'KeyPressEvent', 110808, 'n', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000954', 'KeyPressEvent', 110969.5, 'g', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000955', 'KeyPressEvent', 111131, ' ', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000956', 'KeyPressEvent', 111292.5, 'm', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000957', 'KeyPressEvent', 111454, 'u', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000958', 'KeyPressEvent', 111615.5, 'c', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000959', 'KeyPressEvent', 111777, 'h', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000960', 'KeyPressEvent', 111938.5, 'Enter', '00000000-0000-4000-8000-000000000213', '2025-06-30 10:02:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000214', 'And after that?', 'text', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', '2025-06-30 10:02:03', '2025-06-30 10:02:03');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000215', 'some trees', 'text', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000004', '2025-06-30 10:04:00', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000961', 'KeyPressEvent', 230000.1, 's', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000962', 'KeyPressEvent', 230161.6, 'o', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000963', 'KeyPressEvent', 230323.1, 'm', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000964', 'KeyPressEvent', 230484.6, 'e', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000965', 'KeyPressEvent', 230646.1, ' ', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000966', 'KeyPressEvent', 230807.6, 't', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000967', 'KeyPressEvent', 230969.1, 'r', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000968', 'KeyPressEvent', 231130.6, 'e', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000969', 'KeyPressEvent', 231292.1, 'e', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000970', 'KeyPressEvent', 231453.6, 's', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000971', 'KeyPressEvent', 231615.1, 'Enter', '00000000-0000-4000-8000-000000000215', '2025-06-30 10:04:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000216', 'Which trees?', 'text', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', '2025-06-30 10:04:02', '2025-06-30 10:04:02');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000217', 'dark green', 'text', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000004', '2025-06-30 10:07:00', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000972', 'KeyPressEvent', 410000.9, 'd', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000973', 'KeyPressEvent', 410162.4, 'a', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000974', 'KeyPressEvent', 410323.9, 'r', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000975', 'KeyPressEvent', 410485.4, 'k', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000976', 'KeyPressEvent', 410646.9, ' ', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000977', 'KeyPressEvent', 410808.4, 'g', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000978', 'KeyPressEvent', 410969.9, 'r', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000979', 'KeyPressEvent', 411131.4, 'e', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000980', 'KeyPressEvent', 411292.9, 'e', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000981', 'KeyPressEvent', 411454.4, 'n', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "event" ("id", "type", "timestamp", "key", "messageId", "createdAt")
  VALUES ('00000000-0000-4000-8000-000000000982', 'KeyPressEvent', 411615.9, 'Enter', '00000000-0000-4000-8000-000000000217', '2025-06-30 10:07:00');
INSERT INTO "message" ("id", "content", "inputType", "exchangeId", "senderId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000218', 'Did you see any animals?', 'text', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000001', '2025-06-30 10:07:03', '2025-06-30 10:07:03');
INSERT INTO "setting" ("id", "modelProvider", "model", "apiKey", "language", "createdAt", "updatedAt", "email")
  VALUES ('00000000-0000-4000-8000-000000000081', 'OpenAI', 'gpt-4o-2024-11-20', 'sk-e2e-left-by-an-earlier-version', 'fr', '2025-06-30 08:00:00', '2025-06-30 08:00:00', 'researcher@example.org');
INSERT INTO "audio" ("id", "transcription", "blobPath", "exchangeId", "messageId", "createdAt", "updatedAt")
  VALUES ('00000000-0000-4000-8000-000000000091', 'two ducks', '/nowhere/two-ducks.webm', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000119', '2025-06-30 08:00:00', '2025-06-30 08:00:00');
COMMIT;
