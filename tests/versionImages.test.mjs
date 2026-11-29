import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { imageVersion, versionImages } from '../scripts/version-images.mjs';

test('public image URLs change with image bytes and stay stable between unchanged builds', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'site-image-versions-'));
  t.after(async () => {
    assert.ok(resolve(root).startsWith(`${resolve(tmpdir())}${sep}site-image-versions-`));
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(join(root, 'public/img'), { recursive: true });
  const source = join(root, 'public/img/cover.jpg');
  const plugin = versionImages();
  plugin.configResolved({ root });
  const context = { addWatchFile() {} };
  const code = `{"cover":"/img/cover.jpg","relative":"img/cover.jpg","remote":"https://example.org/img/cover.jpg"}`;
  const build = () => {
    plugin.buildStart();
    return plugin.transform.call(context, code, join(root, 'content/mod.json')).code;
  };
  await writeFile(source, 'first');
  const first = build();
  assert.equal(first, build());
  const data = JSON.parse(first);
  assert.equal(data.cover, `/img/cover.jpg?v=${imageVersion('first')}`);
  assert.equal(data.relative, `img/cover.jpg?v=${imageVersion('first')}`);
  assert.equal(data.remote, 'https://example.org/img/cover.jpg');
  await writeFile(source, 'second');
  assert.notEqual(first, build());
  assert.equal(
    plugin.transform.call(context, `const x = '/img/missing.png'`, join(root, 'src/test.js')),
    null,
  );
  assert.equal(plugin.transform.call(context, code, join(root, 'node_modules/lib.js')), null);
});
