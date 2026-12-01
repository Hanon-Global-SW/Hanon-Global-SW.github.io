import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderIndex } from '../lib/render.mjs';

const plugin = (over = {}) => ({
  name: 'foo', title: 'Foo', version: '1.2.1', requiredCore: '2.462.3',
  repoUrl: 'https://github.com/acme/foo', hpiUrl: 'https://dl.example/foo.hpi', ...over,
});
const opts = { siteUrl: 'https://hanon-global-sw.github.io', generatedAt: '2026-12-01T00:00:00Z' };

test('renderIndex shows update-site URL, cert instructions and one row per plugin', () => {
  const html = renderIndex([plugin(), plugin({ name: 'bar', title: 'Bar' })], opts);
  assert.ok(html.includes('https://hanon-global-sw.github.io/update-center.json'));
  assert.ok(html.includes('update-center-rootCAs'));
  assert.equal(html.match(/<tr class="plugin">/g).length, 2);
  assert.ok(html.includes('1.2.1') && html.includes('2.462.3') && html.includes('https://dl.example/foo.hpi'));
});

test('renderIndex escapes HTML-special characters in plugin fields', () => {
  const html = renderIndex([plugin({ title: '<b>&"x"' })], opts);
  assert.ok(!html.includes('<b>&"x"'));
  assert.ok(html.includes('&lt;b&gt;&amp;&quot;x&quot;'));
});
