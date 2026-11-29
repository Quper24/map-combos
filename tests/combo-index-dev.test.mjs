import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('the combo index loads through Vite client import analysis in dev mode', async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const client = server.environments.client;
    const { code: importer } = await client.transformRequest('/src/data/comboIndex.js');
    assert.match(importer, /virtual:combo-index/);
    const { code: index } = await client.transformRequest('virtual:combo-index');
    assert.match(index, /export default \{"byVersion":/);
  } finally {
    await server.close();
  }
});
