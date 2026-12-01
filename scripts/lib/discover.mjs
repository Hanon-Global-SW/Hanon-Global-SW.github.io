import crypto from 'node:crypto';
import { readHpi } from './manifest.mjs';

const API = 'https://api.github.com';

async function listRepos({ org, token, fetchImpl }) {
  const repos = [];
  for (let page = 1; ; page++) {
    const res = await fetchImpl(`${API}/orgs/${org}/repos?type=public&per_page=100&page=${page}`, { headers: headers(token) });
    if (!res.ok) throw new Error(`listing repos of ${org} failed: HTTP ${res.status}`);
    const batch = await res.json();
    repos.push(...batch);
    if (batch.length < 100) return repos;
  }
}

function headers(token) {
  const h = { Accept: 'application/vnd.github+json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function loadPlugin({ org, repo, token, fetchImpl }) {
  const relRes = await fetchImpl(`${API}/repos/${org}/${repo.name}/releases/latest`, { headers: headers(token) });
  if (!relRes.ok) throw new Error(`${repo.name}: no latest release (HTTP ${relRes.status})`);
  const release = await relRes.json();
  const hpis = (release.assets ?? []).filter((a) => a.name.endsWith('.hpi'));
  if (hpis.length !== 1) throw new Error(`${repo.name}: release ${release.tag_name} must have exactly one .hpi asset, found ${hpis.length}`);

  const dl = await fetchImpl(hpis[0].browser_download_url);
  if (!dl.ok) throw new Error(`${repo.name}: downloading ${hpis[0].name} failed (HTTP ${dl.status})`);
  const bytes = new Uint8Array(await dl.arrayBuffer());
  const hash = (alg) => crypto.createHash(alg).update(bytes).digest('hex');

  return {
    ...readHpi(bytes),
    repo: repo.name,
    repoUrl: repo.html_url,
    hpiUrl: hpis[0].browser_download_url,
    sha1: hash('sha1'),
    sha256: hash('sha256'),
    releaseTag: release.tag_name,
    releasedAt: release.published_at,
  };
}

export async function discoverPlugins({ org, topic, token, fetchImpl = fetch }) {
  const repos = (await listRepos({ org, token, fetchImpl })).filter((r) => !r.archived && (r.topics ?? []).includes(topic));
  if (repos.length === 0) throw new Error(`no plugins found: no public repos in ${org} with topic ${topic}`);
  return Promise.all(repos.map((repo) => loadPlugin({ org, repo, token, fetchImpl })));
}
