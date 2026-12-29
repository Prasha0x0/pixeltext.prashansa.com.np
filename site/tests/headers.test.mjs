import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildHeaders } from '../scripts/build-headers.mjs';

test('stable downloads, immutable assets and inline code', async t => {
  const dist = await mkdtemp(join(tmpdir(), 'site-headers-'));
  t.after(() => rm(dist, { recursive: true, force: true }));
  const template = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  for (const section of ['paper']) {
    await mkdir(join(dist, section));
    await writeFile(join(dist, section, `${section}.pdf`), '%PDF');
  }
  await mkdir(join(dist,'ocr'));
  await writeFile(join(dist,'ocr','worker.min.js'),'');
  const index = join(dist, 'index.html');
  await writeFile(index, '<script src="/theme-init.js"></script>');
  await buildHeaders(dist, template);
  const output = await readFile(join(dist, '_headers'), 'utf8');
  const wasmRules = output.trim().split(/\n\s*\n/).filter(block => block.includes("'wasm-unsafe-eval'"));
  assert.equal(wasmRules.length, 1);
  assert.ok(wasmRules[0].startsWith('/ocr/worker.min.js\n'));
  assert.match(output, /\/paper\/paper\.pdf\n  Cache-Control: public, max-age=0, must-revalidate/);
  assert.match(output, /\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
  for (const html of ['<script>x()</script>', '<style>b{}</style>', '<b style="">', '<b onclick="">']) {
    await writeFile(index, html);
    await assert.rejects(buildHeaders(dist, template), /inline|forbidden/);
  }
});
