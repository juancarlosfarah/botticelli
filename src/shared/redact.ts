// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Patterns of credentials that providers sometimes echo back in error
 * messages. Anything matching is replaced before a message is logged or shown.
 */
const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_*.-]{8,}/g, // OpenAI, Anthropic (including masked keys)
  /AIza[0-9A-Za-z_-]{20,}/g, // Google
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g, // GitHub
  /(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, // authorization headers
  /([?&](?:key|api_key|apikey|token)=)[^&\s"']+/gi, // keys in URLs
];

/** Replaces anything that looks like a credential with `[redacted]`. */
export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce(
    (result, pattern) =>
      // without a group, the second one is a place in the text
      result.replace(pattern, (_match: string, prefix: string | number) =>
        typeof prefix === 'string' ? `${prefix}[redacted]` : '[redacted]',
      ),
    text,
  );
}

/** Why something failed, in words that can be logged and shown. */
export const reasonOf = (error: unknown): string =>
  redactSecrets(error instanceof Error ? error.message : String(error));

const SENSITIVE_KEY = /(api[-_]?key|authorization|password|secret|token)$/i;

/**
 * Redacts secrets in any value about to be logged: strings, errors, and the
 * strings and sensitive fields of plain objects and arrays, as deep as the
 * log shows them.
 */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return redactSecrets(value);
  }
  if (value instanceof Error) {
    const copy = new Error(redactSecrets(value.message));
    copy.name = value.name;
    copy.stack = value.stack ? redactSecrets(value.stack) : undefined;
    return copy;
  }
  if (value === null || typeof value !== 'object' || depth > 5) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? '[redacted]' : redactValue(item, depth + 1),
    ]),
  );
}
