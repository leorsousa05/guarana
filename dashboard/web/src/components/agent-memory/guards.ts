export const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export const inSet = (set: ReadonlySet<string>, value: unknown): value is string => typeof value === 'string' && set.has(value);

export const isTruthy = <T>(value: T): value is NonNullable<T> => Boolean(value);
