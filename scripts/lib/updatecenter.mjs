const b64 = (hex) => Buffer.from(hex, 'hex').toString('base64');

function buildDate(iso) {
  return iso.slice(0, 16).replace('T', ' ');
}

export function buildBody(plugins, { id, siteUrl }) {
  const entries = {};
  for (const p of plugins) {
    entries[p.name] = {
      name: p.name,
      title: p.title,
      version: p.version,
      url: p.hpiUrl,
      sha1: b64(p.sha1),
      sha256: b64(p.sha256),
      requiredCore: p.requiredCore,
      dependencies: p.dependencies,
      buildDate: buildDate(p.releasedAt),
      releaseTimestamp: p.releasedAt,
      scm: p.repoUrl,
      wiki: p.url ?? p.repoUrl,
    };
  }
  return { updateCenterVersion: '1', id, connectionCheckUrl: siteUrl, plugins: entries };
}

export function toJsonp(signedBody) {
  return `updateCenter.post(\n${JSON.stringify(signedBody)}\n);\n`;
}
