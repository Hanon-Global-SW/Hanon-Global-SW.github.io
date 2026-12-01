import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseManifest, readHpi } from '../lib/manifest.mjs';
import { makeHpi } from './fixtures/make-hpi.mjs';

test('parseManifest joins 72-col continuation lines', () => {
  const m = parseManifest('Long-Name: Foo\n Plugin\nShort-Name: foo\n');
  assert.equal(m['Long-Name'], 'FooPlugin');
  assert.equal(m['Short-Name'], 'foo');
});

test('readHpi extracts plugin metadata and dependencies', () => {
  const hpi = makeHpi(
    'Short-Name: foo\nLong-Name: Foo Plugin\nPlugin-Version: 1.2.1\nMinimum-Jenkins-Version: 2.462.3\nPlugin-Dependencies: a:1.0,b:2.0;resolution:=optional\n',
  );
  const meta = readHpi(hpi);
  assert.equal(meta.name, 'foo');
  assert.equal(meta.title, 'Foo Plugin');
  assert.equal(meta.version, '1.2.1');
  assert.equal(meta.requiredCore, '2.462.3');
  assert.deepEqual(meta.dependencies, [
    { name: 'a', version: '1.0', optional: false },
    { name: 'b', version: '2.0', optional: true },
  ]);
});

test('readHpi reads the Jenkins-Version key written by the Jenkins plugin build', () => {
  const meta = readHpi(makeHpi('Short-Name: foo\nPlugin-Version: 1.0\nJenkins-Version: 2.580.1\n'));
  assert.equal(meta.requiredCore, '2.580.1');
});

test('readHpi without dependencies yields empty list', () => {
  const meta = readHpi(makeHpi('Short-Name: foo\nPlugin-Version: 1.0\n'));
  assert.deepEqual(meta.dependencies, []);
  assert.deepEqual(meta.developers, []);
});

test('readHpi requires Short-Name and Plugin-Version', () => {
  assert.throws(() => readHpi(makeHpi('Plugin-Version: 1.0\n')), /Short-Name/);
  assert.throws(() => readHpi(makeHpi('Short-Name: foo\n')), /Plugin-Version/);
});
