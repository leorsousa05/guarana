import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';

let vite;
let AgentMemoryDetailsModal;
before(async () => {
  vite = await createServer({ root: new URL('../..', import.meta.url).pathname, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  ({ AgentMemoryDetailsModal } = await vite.ssrLoadModule('/src/components/AgentMemoryDetailsModal.jsx'));
});
after(async () => vite?.close());

test('selection details are an accessible, privacy-bounded dialog with keyboard dismissal and focus restoration', async () => {
  const html = renderToStaticMarkup(React.createElement(AgentMemoryDetailsModal, {
    node: { kind: 'session', run: { sessionID: 'private-id', status: 'running', start: 1_700_000_000_000 } },
    onClose() {}, openerRef: { current: null },
  }));
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="agent-details-title"/);
  assert.match(html, /aria-label="Close details"/);
  assert.match(html, /Observed status/);
  assert.doesNotMatch(html, /private-id/);
  const source = await readFile(new URL('./AgentMemoryDetailsModal.jsx', import.meta.url), 'utf8');
  assert.match(source, /event\.key === 'Escape'/);
  assert.match(source, /event\.shiftKey/);
  assert.match(source, /openerRef\.current\?\.focus\(\)/);
});
