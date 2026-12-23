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
const READ_ALOUD = /^(aria-label|label|placeholder|title|alt)$/;

/**
 * The texts in the source of the interface: those that the app looks up in
 * its translations, and those that are the same in every language.
 */
export function textsOf(folder: string): { looked: string[]; fixed: string[] } {
  const looked = new Set<string>();
  const fixed = new Set<string>();
  const isText = (text: string): boolean => /\p{L}{2}/u.test(text);
  const visit = (node: ts.Node): void => {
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
