import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { discoverPlugins } from './lib/discover.mjs';
import { buildBody, toJsonp } from './lib/updatecenter.mjs';
import { signUpdateCenter } from './lib/sign.mjs';
import { renderIndex } from './lib/render.mjs';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`missing required environment variable ${name}`);
  return value;
}

async function main() {
  const siteUrl = process.env.SITE_URL || 'https://hanon-global-sw.github.io';
  const keyPem = requireEnv('UPDATE_CENTER_KEY');
  const certPem = requireEnv('UPDATE_CENTER_CERT');

  const plugins = await discoverPlugins({
    org: 'Hanon-Global-SW',
    topic: 'jenkins-plugin',
    token: process.env.GITHUB_TOKEN,
  });

  const signed = signUpdateCenter(buildBody(plugins, { id: 'hanon', siteUrl }), keyPem, certPem);

  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/update-center.json', toJsonp(signed));
  writeFileSync('dist/update-center.actual.json', JSON.stringify(signed));
  writeFileSync('dist/index.html', renderIndex(plugins, { siteUrl, generatedAt: new Date().toISOString() }));
  writeFileSync('dist/hanon-update-center.crt', certPem);
  copyFileSync('site/style.css', 'dist/style.css');
  console.log(`built ${plugins.length} plugin(s): ${plugins.map((p) => `${p.name}@${p.version}`).join(', ')}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
