// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { AnchorHTMLAttributes, ReactElement } from 'react';
import ReactMarkdown from 'react-markdown';

/**
 * Web pages open in the browser. Any other address would take the participant
 * out of the interview, or do nothing, so only its text is shown.
 */
const Link = ({
  href,
  children,
}: AnchorHTMLAttributes<HTMLAnchorElement>): ReactElement =>
  /^https:\/\//i.test(href ?? '') ? (
    <a href={href}>{children}</a>
  ) : (
    <>{children}</>
  );

/** Shows what a researcher, a participant or a model has written. */
export default function Markdown({
  children,
}: {
  children: string;
}): ReactElement {
  return <ReactMarkdown components={{ a: Link }}>{children}</ReactMarkdown>;
}
