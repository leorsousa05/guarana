const secretLike = /sk-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]+|api[_-]?key|token|password|secret|bearer/i;

/** Returns the tool name only when it is short, identifier-like and free of secret-looking text. */
export function safeToolName(value: unknown): string | null {
  return typeof value === 'string'
    && value.length <= 40
    && /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(value)
    && !secretLike.test(value)
    ? value
    : null;
}

/** Returns the agent label only when it is short, identifier-like and free of secret-looking text. */
export function safeAgentLabel(value: unknown): string | null {
  return typeof value === 'string'
    && value.length <= 48
    && /^[A-Za-z0-9_-]+$/.test(value)
    && !secretLike.test(value)
    ? value
    : null;
}
