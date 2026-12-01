# Jenkins Update Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a signed Jenkins Update Site (`update-center.json`) plus an English index page for Hanon-Global-SW Jenkins plugins via GitHub Pages.

**Architecture:** A Node (ESM, no build step) script discovers plugin repos by GitHub topic, downloads each latest-release `.hpi`, extracts manifest metadata, assembles and signs `update-center.json`, renders `index.html`, and a GitHub Actions workflow deploys `dist/` to Pages.

**Tech Stack:** Node 24 (`node:test`, `node:crypto`, global `fetch`), `fflate` (zip reading), GitHub Actions + Pages, Docker Jenkins for integration check.

**Spec:** `docs/superpowers/specs/2026-12-01-jenkins-update-site-design.md`

## Global Constraints

- Site URL: `https://hanon-global-sw.github.io/update-center.json`; site `id` is `hanon`.
- Discovery: public, non-archived repos of org `Hanon-Global-SW` with topic `jenkins-plugin`; latest release must have exactly one `.hpi` asset.
- Signing: RSA 4096 key in secret `UPDATE_CENTER_KEY`, cert in `UPDATE_CENTER_CERT`; SHA-1 and SHA-512 digests/signatures over canonical JSON; no key or token committed.
- `.hpi` files are referenced by Release asset URL, not hosted on Pages.
- Any failure fails the workflow (previous deployment stays live).
- Page is English, plain HTML/CSS, no JS framework. Do all work in the worktree on branch `feat/update-site`; never commit on `main`.

## Review Focus

- A repo with topic but no releases, or latest release with zero/two `.hpi` assets → error naming the repo.
- Manifest without `Plugin-Dependencies` or with `resolution:=optional` dependencies → empty list / `optional: true`.
- Manifest lines wrapped at 72 columns (continuation lines start with a space) → joined correctly.
- Non-ASCII or HTML-special characters in plugin titles/descriptions → valid JSON, escaped HTML in `index.html`.
- Zero plugins discovered → build fails rather than publishing an empty site.

---

### Task 1: Project scaffold and manifest parser

**Files:**
- Create: `package.json`, `scripts/lib/manifest.mjs`, `scripts/test/manifest.test.mjs`, `scripts/test/fixtures/make-hpi.mjs`
- Modify: `.gitignore` (add `dist/`, `node_modules/`)

**Interfaces:**
- Produces: `parseManifest(text: string): Record<string,string>` and `readHpi(buf: Uint8Array): PluginMeta` where
  `PluginMeta = { name, title, version, requiredCore, url?: string, developers: string[], dependencies: {name, version, optional}[] }`.
  `makeHpi(manifestText): Uint8Array` test helper builds an in-memory zip with `META-INF/MANIFEST.MF`.

- [ ] **Step 1:** `package.json` (`"type":"module"`, `"scripts": {"test":"node --test scripts/test/","build":"node scripts/build.mjs"}`), `npm i fflate`.
- [ ] **Step 2: Write failing tests** in `manifest.test.mjs`:
  - `parseManifest` joins 72-col continuation lines (a line starting with one space continues the previous value).
  - `readHpi(makeHpi("Short-Name: foo\nLong-Name: Foo Plugin\nPlugin-Version: 1.2.1\nMinimum-Jenkins-Version: 2.462.3\nPlugin-Dependencies: a:1.0,b:2.0;resolution:=optional\n"))` returns name `foo`, title `Foo Plugin`, version `1.2.1`, requiredCore `2.462.3`, dependencies `[{name:'a',version:'1.0',optional:false},{name:'b',version:'2.0',optional:true}]`.
  - Missing `Plugin-Dependencies` → `dependencies: []`; missing `Short-Name` or `Plugin-Version` → throws `/Short-Name/`.
- [ ] **Step 3:** Run `npm test` → FAIL (module missing).
- [ ] **Step 4:** Implement `manifest.mjs` with `fflate.unzipSync(buf, {filter: f => f.name === 'META-INF/MANIFEST.MF'})`; developers from `Plugin-Developers` split on `,`.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: parse plugin manifest from hpi`.

### Task 2: Canonical JSON and signature

**Files:**
- Create: `scripts/lib/sign.mjs`, `scripts/test/sign.test.mjs`

**Interfaces:**
- Produces: `canonicalize(value): string` (keys sorted lexicographically at every level, no whitespace, standard JSON string escaping);
  `signUpdateCenter(body: object, keyPem: string, certPem: string): object` returns a copy of `body` with a `signature` object:
  `{ certificates: [base64 DER], correct_digest: base64(SHA-1), correct_digest512: hex(SHA-512), correct_signature: hex(SHA1withRSA), correct_signature512: hex(SHA512withRSA) }` computed over `canonicalize(body)` (body without `signature`).

- [ ] **Step 1: Write failing tests:** `canonicalize({b:1,a:{d:2,c:[3,"x"]}}) === '{"a":{"c":[3,"x"],"d":2},"b":1}'`; with a key/cert generated in the test via `openssl` (`child_process.execFileSync`) in a temp dir, `signUpdateCenter` output verifies: `crypto.verify('sha512', Buffer.from(canonicalize(body)), cert.publicKey, Buffer.from(sig512,'hex'))` is true, digests equal `crypto.createHash` results, `certificates[0]` equals the cert DER base64; tampering `body.plugins` after signing makes verification fail.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement with `node:crypto` (`createSign('RSA-SHA1')`, `'RSA-SHA512'`, `X509Certificate(certPem).raw` for DER).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: canonical JSON signing`.

### Task 3: Plugin discovery from GitHub

**Files:**
- Create: `scripts/lib/discover.mjs`, `scripts/test/discover.test.mjs`

**Interfaces:**
- Consumes: `readHpi` (Task 1).
- Produces: `discoverPlugins({org, topic, token, fetchImpl = fetch}): Promise<Plugin[]>` where
  `Plugin = PluginMeta & { repo: string, repoUrl: string, hpiUrl: string, sha1: string(hex), sha256: string(hex), releaseTag: string, releasedAt: string(ISO) }`; `hpiUrl` is the asset `browser_download_url`.

- [ ] **Step 1: Write failing tests** with a fake `fetchImpl` (routes: `/orgs/{org}/repos`, `/repos/{org}/{repo}/topics`-via repo `topics` field, `/releases/latest`, asset download returning `makeHpi(...)` bytes):
  - returns one Plugin per repo carrying the topic, ignoring archived repos and repos without the topic;
  - hash fields equal `crypto` digests of the downloaded bytes;
  - repo with no latest release (404) → rejects `/bitbucket-plugin.*release/`;
  - release with 0 or 2 `.hpi` assets → rejects naming the repo;
  - no matching repos → rejects `/no plugins/i`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement with paginated `GET https://api.github.com/orgs/{org}/repos?type=public&per_page=100`, `Authorization: Bearer` when token given; follow redirects for asset download using `Accept: application/octet-stream`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: discover plugin releases`.

### Task 4: Update-center body assembly

**Files:**
- Create: `scripts/lib/updatecenter.mjs`, `scripts/test/updatecenter.test.mjs`

**Interfaces:**
- Consumes: `Plugin` (Task 3), `signUpdateCenter` (Task 2).
- Produces: `buildBody(plugins: Plugin[], {id: 'hanon', siteUrl: string}): object` → `{updateCenterVersion:'1', id, connectionCheckUrl: siteUrl, plugins: { [name]: {name,title,version,url,sha1(base64),sha256(base64),requiredCore,dependencies,buildDate(YYYY-MM-DD HH:mm),releaseTimestamp(ISO),scm,wiki} } }`; `toJsonp(signedBody): string` → `updateCenter.post(\n<json>\n);`.

- [ ] **Step 1: Write failing tests:** body keys/values for one plugin with the spec's values (`url` = hpiUrl; sha1/sha256 base64 form of the hex inputs; dependencies carried with `optional`); non-ASCII title survives `JSON.parse(JSON.stringify())`; `toJsonp` starts with `updateCenter.post(` and ends with `);`; the JSON inside parses.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: assemble update-center body`.

### Task 5: Index page and build orchestrator

**Files:**
- Create: `scripts/lib/render.mjs`, `scripts/build.mjs`, `site/style.css`, `scripts/test/render.test.mjs`

**Interfaces:**
- Consumes: Tasks 3–4, `signUpdateCenter`.
- Produces: `renderIndex(plugins: Plugin[], {siteUrl, generatedAt}): string`; `build.mjs` reads env `GITHUB_TOKEN`, `UPDATE_CENTER_KEY`, `UPDATE_CENTER_CERT`, `SITE_URL` (default `https://hanon-global-sw.github.io`) and writes `dist/update-center.json` (JSONP), `dist/update-center.actual.json`, `dist/index.html`, `dist/style.css`, `dist/hanon-update-center.crt`.

- [ ] **Step 1: Write failing tests:** `renderIndex` contains the update-site URL, one table row per plugin with name, version, required Jenkins and `.hpi` link; a title like `<b>&"x"` is HTML-escaped; contains the `update-center-rootCAs` instruction.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `renderIndex` (template string, escape helper) and `build.mjs` (exit non-zero on any error; missing key/cert env is an error).
- [ ] **Step 4:** `npm test` → PASS; run `node scripts/build.mjs` locally with a throwaway openssl key and `GITHUB_TOKEN=$(gh auth token)` — requires the topic to exist, so this is deferred to Task 7 if not yet applied.
- [ ] **Step 5:** Commit `feat: render index and build dist`.

### Task 6: Workflow, README and key setup docs

**Files:**
- Create: `.github/workflows/pages.yml`, `README.md`

- [ ] **Step 1:** Workflow: triggers `push` to `main`, `schedule` daily, `workflow_dispatch`, `repository_dispatch` type `plugin-released`; permissions `contents: read, pages: write, id-token: write`; steps checkout → setup-node 24 → `npm ci` → `npm test` → `npm run build` (env from secrets, `GITHUB_TOKEN`) → `actions/upload-pages-artifact` (`dist`) → `actions/deploy-pages`; `concurrency: pages`.
- [ ] **Step 2:** README documents: purpose, registering the site in Jenkins, installing the cert into `update-center-rootCAs/`, one-time key/cert generation (`openssl genrsa -out key.pem 4096`; `openssl req -new -x509 -days 1825 -key key.pem -out cert.pem -subj "/CN=Hanon Global SW Update Center"`), secrets setup, cert rotation, adding a plugin (topic + `.hpi` release asset).
- [ ] **Step 3:** Validate YAML: `python3 -c "import yaml;yaml.safe_load(open('.github/workflows/pages.yml'))"` → no error.
- [ ] **Step 4:** Commit `ci: pages workflow and docs`.

### Task 7: Real-Jenkins verification and rollout

**Files:** none new (fixes go to the owning task's files).

- [ ] **Step 1:** Add topic: `gh repo edit Hanon-Global-SW/bitbucket-plugin --add-topic jenkins-plugin` and the same for `jenkins-hierarchical-jobs`.
- [ ] **Step 2:** Generate a throwaway key/cert in `/tmp`, run `npm run build` locally with env set; serve `dist/` with `python3 -m http.server 8080`.
- [ ] **Step 3:** Run `docker run -d -p 8081:8080 -v /tmp/jhome:/var/jenkins_home jenkins/jenkins:lts-jdk21`, copy the throwaway cert to `/tmp/jhome/update-center-rootCAs/`, add `http://host.docker.internal:8080/update-center.json` as an update site, click **Verify signature** → expected "OK"; install `jenkins-hierarchical-jobs` from the Plugin Manager → expected installed. If verification fails, fix `sign.mjs`/`canonicalize` (compare against `jenkins-infra/update-center2` output) and re-run Tasks 2 tests.
- [ ] **Step 4:** Create the org repo and push (confirm with the user first — this changes the org): `gh repo create Hanon-Global-SW/Hanon-Global-SW.github.io --public`, push `main` and open a PR from `feat/update-site`; generate the real key/cert, `gh secret set UPDATE_CENTER_KEY`/`UPDATE_CENTER_CERT`, enable Pages (`gh api -X POST repos/.../pages -f build_type=workflow`); merge and run the workflow.
- [ ] **Step 5:** Verify `curl -s https://hanon-global-sw.github.io/update-center.json | head -c 200` begins with `updateCenter.post(` and the live page lists both plugins; clean up the Docker container and `/tmp` files.
