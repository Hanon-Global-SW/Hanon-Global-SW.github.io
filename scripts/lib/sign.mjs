import crypto from 'node:crypto';

export function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function sign(algorithm, data, keyPem) {
  return crypto.sign(algorithm, data, keyPem).toString('hex');
}

export function signUpdateCenter(body, keyPem, certPem) {
  const canonical = Buffer.from(canonicalize(body));
  const cert = new crypto.X509Certificate(certPem);
  return {
    ...body,
    signature: {
      certificates: [cert.raw.toString('base64')],
      correct_digest: crypto.createHash('sha1').update(canonical).digest('base64'),
      correct_digest512: crypto.createHash('sha512').update(canonical).digest('hex'),
      correct_signature: sign('sha1', canonical, keyPem),
      correct_signature512: sign('sha512', canonical, keyPem),
    },
  };
}
