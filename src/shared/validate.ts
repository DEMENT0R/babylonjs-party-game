/** Мини-валидаторы времени исполнения — схемы сообщений игр строятся на них. */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function asString(v: unknown, field: string): string {
  if (typeof v !== 'string') throw new TypeError(`${field}: ожидалась строка`);
  return v;
}

export function asNumber(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new TypeError(`${field}: ожидалось число`);
  }
  return v;
}

export function asBoolean(v: unknown, field: string): boolean {
  if (typeof v !== 'boolean') throw new TypeError(`${field}: ожидался boolean`);
  return v;
}

export function asStringArray(v: unknown, field: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
    throw new TypeError(`${field}: ожидался string[]`);
  }
  return v as string[];
}

/** Оборачивает валидатор: бросает {@link TypeError} с контекстом сообщения. */
export function validate<T>(v: unknown, field: string, fn: (x: unknown) => T): T {
  try {
    return fn(v);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new TypeError(`${field}: ${msg}`);
  }
}
