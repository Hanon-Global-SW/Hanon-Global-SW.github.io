import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { discoverPlugins } from '../lib/discover.mjs';
import { makeHpi } from './fixtures/make-hpi.mjs';

const hpiBytes = makeHpi('Short-Name: foo\nLong-Name: Foo\nPlugin-Version: 1.2.1\n');

function fakeFetch({ repos, releases = {}, hpi = hpiBytes }) {
  return async (url) => {
    const u = new URL(url);
    if (u.pathname === '/orgs/acme/repos') return Response.json(u.searchParams.get('page') === '1' ? repos : []);
    const m = u.pathname.match(/^\/repos\/acme\/([^/]+)\/releases\/latest$/);
    if (m) {
      const rel = releases[m[1]];
      return rel ? Response.json(rel) : new Response('{}', { status: 404 });
    }
    if (u.host === 'dl.example') return new Response(hpi);
    return new Response('?', { status: 500 });
  };
}

const release = (assets) => ({
  tag_name: 'v1.2.1',
  published_at: '2026-11-11T02:58:04Z',
  assets: assets.map((name) => ({ name, browser_download_url: `https://dl.example/${name}` })),
});
const repo = (name, topics = ['jenkins-plugin'], archived = false) => ({
  name, html_url: `https://github.com/acme/${name}`, archived, topics,
});
const run = (opts) => discoverPlugins({ org: 'acme', topic: 'jenkins-plugin', fetchImpl: fakeFetch(opts) });

test('returns one plugin per topic repo, skipping archived and untagged repos', async () => {
  const plugins = await run({
    repos: [repo('foo'), repo('old', ['jenkins-plugin'], true), repo('site', [])],
    releases: { foo: release(['foo.hpi']) },
  });
  assert.equal(plugins.length, 1);
  const p = plugins[0];
  assert.equal(p.name, 'foo');
  assert.equal(p.repo, 'foo');
  assert.equal(p.hpiUrl, 'https://dl.example/foo.hpi');
  assert.equal(p.releaseTag, 'v1.2.1');
  assert.equal(p.sha1, crypto.createHash('sha1').update(hpiBytes).digest('hex'));
  assert.equal(p.sha256, crypto.createHash('sha256').update(hpiBytes).digest('hex'));
});

test('repo without a latest release fails naming the repo', async () => {
  await assert.rejects(run({ repos: [repo('foo')] }), /foo.*release/i);
});

test('release with zero or several hpi assets fails naming the repo', async () => {
  await assert.rejects(run({ repos: [repo('foo')], releases: { foo: release(['README.md']) } }), /foo.*\.hpi/);
  await assert.rejects(run({ repos: [repo('foo')], releases: { foo: release(['a.hpi', 'b.hpi']) } }), /foo.*\.hpi/);
});

test('no matching repos fails instead of producing an empty list', async () => {
  await assert.rejects(run({ repos: [repo('site', [])] }), /no plugins/i);
});
