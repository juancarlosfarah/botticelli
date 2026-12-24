// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/** Whether a statement only writes to the log, as in `log.debug('…')`. */
const isLogging = ({ type, expression }) =>
  type === 'ExpressionStatement' &&
  expression.type === 'CallExpression' &&
  expression.callee.type === 'MemberExpression' &&
  expression.callee.object.name === 'log';

/** Whether there is nothing else in a block. */
const isOnlyLogging = ({ type, body }) =>
  type === 'BlockStatement' && body.length > 0 && body.every(isLogging);

/**
 * Leaves out what the log says: another text there is no fault of the app.
 * The dashboard says how many faults were left out, and why.
 */
export const strykerPlugins = [
  {
    kind: 'Ignore',
    name: 'log',
    value: {
      shouldIgnore: ({ node }) =>
        isLogging(node) || isOnlyLogging(node)
          ? 'only changes what the log says'
          : undefined,
    },
  },
];
