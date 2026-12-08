import { createHash } from "node:crypto";

const TTL = 5 * 60 * 1000;
const MAX_BYTES = 8 * 1024 * 1024;
const values = new Map<
  string,
  { value: unknown; bytes: number; expires: number }
>();
const pending = new Map<string, Promise<unknown>>();
export const cacheKey = (...parts: unknown[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");
export function clearGenerationCache() {
  values.clear();
}

// Server memory only; callers include an API-key fingerprint and configuration.
// Store only validated values and never persist document text or credentials.
export async function reuseValidated<T>(
  key: string,
  create: () => Promise<T>,
  onHit: () => void,
  accept: (value: T) => boolean = () => true,
): Promise<T> {
  for (const [id, entry] of values)
    if (entry.expires <= Date.now()) values.delete(id);
  const existing = values.get(key);
  if (existing) {
    onHit();
    return structuredClone(existing.value) as T;
  }
  const inflight = pending.get(key);
  if (inflight) {
    onHit();
    return structuredClone(await inflight) as T;
  }
  const task = (async () => {
    const value = await create();
    const bytes = Buffer.byteLength(JSON.stringify(value));
    if (accept(value) && bytes <= MAX_BYTES) {
      values.set(key, {
        value: structuredClone(value),
        bytes,
        expires: Date.now() + TTL,
      });
      let size = [...values.values()].reduce(
        (sum, entry) => sum + entry.bytes,
        0,
      );
      while (values.size > 16 || size > MAX_BYTES) {
        const oldest = values.keys().next().value!;
        size -= values.get(oldest)!.bytes;
        values.delete(oldest);
      }
    }
    return value;
  })();
  pending.set(key, task);
  try {
    return structuredClone(await task);
  } finally {
    pending.delete(key);
  }
}
