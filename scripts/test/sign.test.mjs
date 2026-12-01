import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { canonicalize, signUpdateCenter } from '../lib/sign.mjs';

function makeKeyAndCert() {
  const dir = mkdtempSync(path.join(tmpdir(), 'sign-'));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', key, '-out', cert, '-subj', '/CN=test'], { stdio: 'ignore' });
  return { keyPem: readFileSync(key, 'utf8'), certPem: readFileSync(cert, 'utf8') };
}

test('canonicalize sorts keys at every level without whitespace', () => {
  assert.equal(canonicalize({ b: 1, a: { d: 2, c: [3, 'x'] } }), '{"a":{"c":[3,"x"],"d":2},"b":1}');
});

test('canonicalize omits undefined values like JSON.stringify does', () => {
  assert.equal(canonicalize({ a: undefined, b: [{ n: 'x', v: undefined }] }), '{"b":[{"n":"x"}]}');
});

test('signUpdateCenter produces verifiable digests and signatures', () => {
  const { keyPem, certPem } = makeKeyAndCert();
  const body = { id: 'hanon', plugins: { foo: { version: '1.0' } } };
  const signed = signUpdateCenter(body, keyPem, certPem);
  const canonical = Buffer.from(canonicalize(body));
  const cert = new crypto.X509Certificate(certPem);
  const sig = signed.signature;

  assert.deepEqual(signed.plugins, body.plugins);
  assert.equal(sig.certificates[0], cert.raw.toString('base64'));
  assert.equal(sig.correct_digest, crypto.createHash('sha1').update(canonical).digest('base64'));
  assert.equal(sig.correct_digest512, crypto.createHash('sha512').update(canonical).digest('hex'));
  assert.ok(crypto.verify('sha1', canonical, cert.publicKey, Buffer.from(sig.correct_signature, 'hex')));
  assert.ok(crypto.verify('sha512', canonical, cert.publicKey, Buffer.from(sig.correct_signature512, 'hex')));

  const tampered = Buffer.from(canonicalize({ ...body, plugins: {} }));
  assert.equal(crypto.verify('sha512', tampered, cert.publicKey, Buffer.from(sig.correct_signature512, 'hex')), false);
});
