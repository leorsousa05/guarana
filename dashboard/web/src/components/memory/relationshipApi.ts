export async function sendMemoryRelationship(
  method: string,
  payload: unknown,
  request: (input: string, init?: RequestInit) => Promise<Response> = (...args) => globalThis.fetch(...args),
): Promise<unknown> {
  const response = await request('/api/memory/relationships', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const error: Error & { status?: number } = new Error('relationship request failed');
    error.status = response.status;
    throw error;
  }
  return response.json?.().catch?.(() => null) ?? null;
}
