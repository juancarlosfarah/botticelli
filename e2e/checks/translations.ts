// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const LOCALES = path.resolve(__dirname, '../../src/shared/locales');

/** The app's texts in a language, by the English text. */
export const translations = (language: string): Record<string, string> =>
  JSON.parse(
    fs.readFileSync(path.join(LOCALES, language, 'translation.json'), 'utf8'),
  );

/** Attributes that people read, or have read to them. */
const READ_ALOUD = /^(aria-label|placeholder|title|alt)$/;
/** Functions whose texts are for the log. */
const LOGS = /^(console|log)\.\w+$/;
/** Errors that only the log shows. */
const NOT_SHOWN = [
  'The bridge to the main process is missing.',
  'Transcription failed',
];

/**
 * The texts in the source of the interface: those that the app looks up in
 * its translations, and those that are the same in every language. Constants
 * and errors are looked up by their names, so all other sentences count as
 * looked up.
 */
export function textsOf(folder: string): { looked: string[]; fixed: string[] } {
  const looked = new Set<string>();
  const fixed = new Set<string>();
  const isText = (text: string): boolean =>
    /\p{L}{2}/u.test(text) && text.trim() !== 'Botticelli';
  const isSentence = (text: string): boolean =>
    /^\p{Lu}.*\p{L} .*\p{L}/u.test(text) && !NOT_SHOWN.includes(text);
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && LOGS.test(node.expression.getText())) {
      return;
    }
    if (
      ts.isCallExpression(node) &&
      /^(\w+\.)?t$/.test(node.expression.getText()) &&
      node.arguments[0]
    ) {
      const strings = (part: ts.Node): void => {
        if (ts.isStringLiteralLike(part)) looked.add(part.text);
        else part.forEachChild(strings);
      };
      strings(node.arguments[0]);
    } else if (ts.isJsxText(node) && isText(node.text)) {
      fixed.add(node.text.replace(/\s+/g, ' ').trim());
    } else if (
      ts.isJsxAttribute(node) &&
      READ_ALOUD.test(node.name.getText()) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      isText(node.initializer.text)
    ) {
      fixed.add(node.initializer.text);
    } else if (ts.isStringLiteralLike(node) && isSentence(node.text)) {
      looked.add(node.text);
    }
    node.forEachChild(visit);
  };
  for (const name of fs.readdirSync(folder, { recursive: true }).map(String)) {
    if (!/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
    visit(
      ts.createSourceFile(
        name,
        fs.readFileSync(path.join(folder, name), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      ),
    );
  }
  return { looked: [...looked].sort(), fixed: [...fixed].sort() };
}

/** Sentences of the main process that the interface never shows. */
const NEVER_SHOWN = [
  // only the log says so: the participant reads something else
  'Invalid recording id.',
  'The recording is not in the recordings folder.',
  'The recording was not found.',
  'Voice input is not set up: {{}} missing. Open Settings, then Set up Botticelli.',
  // the interface never asks for it
  'Unknown example.',
  'Unknown preference.',
  // when the app cannot start: nobody has chosen a language yet
  'Botticelli cannot write to the folder of its data.',
  // a file with one would have been refused before
  'Unknown {{}} "{{}}".',
  // kept with a Question, for whoever reads the export
  'Added the user turn "{{}}" before the first message, because this provider requires conversations to start with a user turn.',
];

/**
 * The sentences in the source of the main process, which tells people why
 * something did not work. `{{}}` stands for a value. Texts without a full stop
 * at their end are for the log, or for another part of the app.
 */
export function answersIn(folder: string): string[] {
  const answers = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && LOGS.test(node.expression.getText())) {
      return;
    }
    let text = '';
    if (ts.isStringLiteralLike(node)) text = node.text;
    if (ts.isTemplateExpression(node)) {
      text = [
        node.head.text,
        ...node.templateSpans.map(({ literal }) => `{{}}${literal.text}`),
      ].join('');
    }
    const isAnswer =
      /^(\p{Lu}|\{\{\}\}).*\p{L}{2} .*\p{L}{2}.*(\.|: \{\{\}\}|\)\{\{\}\})$/u.test(
        text,
      );
    if (isAnswer && !NEVER_SHOWN.includes(text)) answers.add(text);
    node.forEachChild(visit);
  };
  for (const name of fs.readdirSync(folder, { recursive: true }).map(String)) {
    if (!/\.ts$/.test(name) || /(\.test|testing)\.ts$/.test(name)) continue;
    visit(
      ts.createSourceFile(
        name,
        fs.readFileSync(path.join(folder, name), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      ),
    );
  }
  return [...answers].sort();
}

/** The values that a text has places for, such as `{{date}}`. */
export const placesIn = (text: string): string[] =>
  (text.match(/{{\w+}}/g) ?? []).sort();

/** Finds the text that a page shows, with whatever stands in its places. */
export function finder(
  texts: Record<string, string>,
): (shown: string) => string | undefined {
  // as in the English texts of the app, by what is around the places
  const patterns = Object.keys(texts)
    .filter((text) => texts[text] !== text)
    .map((text): [string, RegExp] => [
      text,
      new RegExp(
        `^${text
          .split(/{{\w+}}/)
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('.+')}$`,
        's',
      ),
    ]);
  return (shown) => patterns.find(([, pattern]) => pattern.test(shown))?.[0];
}
