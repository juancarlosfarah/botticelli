// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * The log of an installed copy is a file outside the database and its
 * pseudonymized exports, and logs end up in bug reports. So no log call may
 * print what participants wrote or said, or a whole record (an agent, an
 * experiment, a response from the main process): log its id or a count.
 */

const root = path.resolve(__dirname, '..');

// values that hold participants' words, their names, or whole records
const SENSITIVE = new Set([
  'agent',
  'agents',
  'content',
  'description',
  'email',
  'instance',
  'messages',
  'participant',
  'participants',
  'payload',
  'response',
  'sender',
  'transcript',
  'transcription',
]);

// what may be read from them
const SAFE_FIELDS = new Set(['byteLength', 'error', 'id', 'length', 'size']);

const LOGGERS = new Set(['console', 'log']);
const LEVELS = new Set([
  'debug',
  'error',
  'info',
  'log',
  'silly',
  'verbose',
  'warn',
]);

const isLogCall = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) &&
  ts.isPropertyAccessExpression(node.expression) &&
  ts.isIdentifier(node.expression.expression) &&
  LOGGERS.has(node.expression.expression.text) &&
  LEVELS.has(node.expression.name.text);

/** Whether a value is only used to read a safe field, as in `payload.id`. */
const readsSafeField = (value: ts.Expression): boolean => {
  const { parent } = value;
  return (
    ts.isPropertyAccessExpression(parent) &&
    parent.expression === value &&
    SAFE_FIELDS.has(parent.name.text)
  );
};

/** The sensitive values printed by a file's log calls, as `line: name`. */
const sensitiveLogArguments = (file: string, text: string): string[] => {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: string[] = [];

  const check = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && SENSITIVE.has(node.text)) {
      const { parent } = node;
      // the key of `{ content: … }` is not a value
      const isKey = ts.isPropertyAssignment(parent) && parent.name === node;
      // in `action.payload`, the value is the whole expression
      const value =
        ts.isPropertyAccessExpression(parent) && parent.name === node
          ? parent
          : node;
      if (!isKey && !readsSafeField(value)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        found.push(`${line + 1}: ${node.text}`);
      }
    }
    ts.forEachChild(node, check);
  };

  const visit = (node: ts.Node): void => {
    if (isLogCall(node)) {
      node.arguments.forEach(check);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    if (statSync(file).isDirectory()) {
      return name === 'node_modules' ? [] : sourceFiles(file);
    }
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [file] : [];
  });

const relative = (file: string): string =>
  path.relative(root, file).split(path.sep).join('/');

describe('no log call prints participant data', () => {
  it('flags text, names and whole records', () => {
    const lines = [
      'log.debug(`saveNewMessage:`, exchangeId, content);',
      'log.debug(response);',
      "console.log('[REDUX] updateMessage called', action.payload);",
      "log.debug('Editing human assistant:', { id, name, description });",
      'log.debug(`got agent ${agent.name}`);',
      'log.info(`said ${content.slice(0, 20)}`);',
      'log.debug(type, JSON.stringify(payload));',
    ];
    expect(sensitiveLogArguments('example.ts', lines.join('\n'))).toEqual([
      '1: content',
      '2: response',
      '3: payload',
      '4: description',
      '5: agent',
      '6: content',
      '7: payload',
    ]);
  });

  it('lets ids, counts, errors and other values through', () => {
    const lines = [
      'log.debug(`saved agent ${payload.id}`);',
      'log.debug(`saved agent ${result.payload.id}`);',
      'log.debug(`got ${messages?.length} messages`);',
      'log.warn(`${this.getName()} failed: ${response.error}`);',
      'log.debug(`sending ${request.content.length} characters`);',
      "// log.debug('Loaded audio buffers:', content);",
      "const text = 'log.debug(content)';",
      'send({ content, sender });',
      'log.debug({ content: content.length });',
    ];
    expect(sensitiveLogArguments('example.ts', lines.join('\n'))).toEqual([]);
  });

  it('finds none in the app', () => {
    const offenders = sourceFiles(path.join(root, 'src')).flatMap((file) =>
      sensitiveLogArguments(file, readFileSync(file, 'utf8')).map(
        (found) => `${relative(file)}:${found}`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});
