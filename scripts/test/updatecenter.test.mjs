import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBody, toJsonp } from '../lib/updatecenter.mjs';

const plugin = {
  name: 'foo', title: 'Foo — 플러그인', version: '1.2.1', requiredCore: '2.462.3',
  repo: 'foo', repoUrl: 'https://github.com/acme/foo', hpiUrl: 'https://dl.example/foo.hpi',
  sha1: '00ff', sha256: 'abcdef', releaseTag: 'v1.2.1', releasedAt: '2026-11-11T02:58:04Z',
  dependencies: [{ name: 'a', version: '1.0', optional: true }], developers: [],
};
const opts = { id: 'hanon', siteUrl: 'https://hanon-global-sw.github.io' };

test('buildBody maps plugin metadata into the update-center schema', () => {
  const body = buildBody([plugin], opts);
  assert.equal(body.updateCenterVersion, '1');
  assert.equal(body.id, 'hanon');
  assert.equal(body.connectionCheckUrl, opts.siteUrl);
  const p = body.plugins.foo;
  assert.equal(p.url, 'https://dl.example/foo.hpi');
  assert.equal(p.sha1, Buffer.from('00ff', 'hex').toString('base64'));
  assert.equal(p.sha256, Buffer.from('abcdef', 'hex').toString('base64'));
  assert.equal(p.requiredCore, '2.462.3');
  assert.deepEqual(p.dependencies, [{ name: 'a', version: '1.0', optional: true }]);
  assert.equal(p.releaseTimestamp, '2026-11-11T02:58:04Z');
  assert.equal(p.buildDate, '2026-11-11 02:58');
  assert.equal(p.scm, 'https://github.com/acme/foo');
});

test('non-ASCII titles survive JSON round-trip', () => {
  const body = buildBody([plugin], opts);
  assert.equal(JSON.parse(JSON.stringify(body)).plugins.foo.title, 'Foo — 플러그인');
});

test('toJsonp wraps valid JSON in updateCenter.post', () => {
  const text = toJsonp({ a: 1 });
  assert.ok(text.startsWith('updateCenter.post('));
  assert.ok(text.trimEnd().endsWith(');'));
  assert.deepEqual(JSON.parse(text.slice(text.indexOf('(') + 1, text.lastIndexOf(')'))), { a: 1 });
});
