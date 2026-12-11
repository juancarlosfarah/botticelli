/**
 * Patterns of credentials that providers sometimes echo back in error
 * messages. Anything matching is replaced before a message is logged or shown.
 */
const SECRET_PATTERNS: RegExp[] = [
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g, // Anthropic
  /\bsk-[A-Za-z0-9_*.-]{8,}/g, // OpenAI and compatible (including masked keys)
  /AIza[0-9A-Za-z_-]{20,}/g, // Google
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g, // GitHub
  /(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, // authorization headers
  /([?&](?:key|api_key|apikey|token)=)[^&\s"']+/gi, // keys in URLs
];

/** Replaces anything that looks like a credential with `[redacted]`. */
export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce(
    (result, pattern) =>
      result.replace(pattern, (match: string, prefix?: string) =>
        typeof prefix === 'string' && match.startsWith(prefix)
          ? `${prefix}[redacted]`
          : '[redacted]',
      ),
    text,
  );
}
