# Hanon Global SW Jenkins Update Site — Design

## Goal
Host a signed Jenkins Update Site at `https://hanon-global-sw.github.io/update-center.json` so that Jenkins
(Manage Jenkins → Plugins → Advanced settings → Update Site) can list, install and update Hanon Global SW
plugins. A small English `index.html` documents registration and lists the plugins.

## Success criteria
- A Jenkins instance with the public certificate in `$JENKINS_HOME/update-center-rootCAs/` accepts the site
  ("Verify signature" passes) and installs both current plugins from the Plugin Manager.
- Publishing a new GitHub Release in any plugin repo updates the site without manual edits.
- No signing key or token is committed to the repo.

## Non-goals
- Mirroring the official update center, plugin popularity stats, security warnings, multiple core-version
  channels.
- Hosting `.hpi` files on Pages (Release assets are referenced by URL).

## Facts verified
- Org has two public repos: `bitbucket-plugin` (latest v1.2.1, asset `bitbucket-cloud.hpi`) and
  `jenkins-hierarchical-jobs` (latest v1.1.0, asset `jenkins-hierarchical-jobs.hpi`). Asset names carry no version.
- Jenkins verifies update-site JSON signatures by default; disabling it
  (`-Dhudson.model.DownloadService.noSignatureCheck=true`) is global and test-only, so it is rejected.
- Custom CA certificates are trusted via `$JENKINS_HOME/update-center-rootCAs/`.

## Architecture
Repo `Hanon-Global-SW/Hanon-Global-SW.github.io`, deployed with GitHub Actions → Pages.

```
scripts/
  lib/manifest.mjs   read MANIFEST.MF from an .hpi (zip) -> {name, version, jenkinsVersion, deps, title...}
  lib/discover.mjs   list org repos with topic `jenkins-plugin`, fetch latest release + .hpi asset
  lib/sign.mjs       canonicalise JSON and produce Jenkins signature block
  lib/render.mjs     render index.html from plugin list
  build.mjs          orchestrates; writes dist/
  test/*.test.mjs    node:test unit tests
site/                static assets (style.css)
.github/workflows/pages.yml
dist/                build output (gitignored)
```

### Data flow
1. Trigger: `workflow_dispatch`, daily cron, push to `main`, and `repository_dispatch` (optional hook from plugin release workflows).
2. `discover` queries the org for public, non-archived repos with topic `jenkins-plugin`; for each, gets the latest
   release and its single `.hpi` asset (error if zero or several).
3. Download each `.hpi`, compute sha1 and sha256, parse `META-INF/MANIFEST.MF`
   (`Short-Name`, `Plugin-Version`, `Long-Name`, `Minimum-Jenkins-Version`, `Plugin-Dependencies`, `Url`, `Plugin-Developers`).
4. Build the `update-center.json` body: `updateCenterVersion`, `id`, `connectionCheckUrl`, `plugins` map, `signature`.
   Each plugin: `name, title, version, url (release asset), sha1, sha256, requiredCore, dependencies, buildDate, releaseTimestamp`.
5. Sign with the RSA key from secret `UPDATE_CENTER_KEY` and the certificate from `UPDATE_CENTER_CERT`
   (Jenkins `JSONSignatureValidator` scheme: canonical JSON, SHA-1 and SHA-512 digests, RSA signatures, cert chain).
6. Emit `dist/update-center.json` (wrapped in `updateCenter.post(...)`, as Jenkins' loader expects),
   `dist/update-center.actual.json` (plain), `dist/index.html`, `dist/hanon-update-center.crt` (public cert).
7. Deploy `dist/` via `actions/deploy-pages`.

### index.html
Header, registration steps (URL + cert install), table of plugins (name, version, required Jenkins, repo link, `.hpi` link),
generated timestamp. Plain HTML/CSS, responsive, no JS framework.

## Signing & key management
- One-time: generate a 4096-bit RSA key and self-signed cert (README documents the `openssl` commands). The cert is public;
  the key lives only in GitHub Actions secrets. Long validity (5 years) with a documented rotation procedure.
- Admins install `hanon-update-center.crt` into each Jenkins' `update-center-rootCAs/` once.

## Error handling
- Any API/download/manifest/sign failure fails the workflow, so the previously deployed site stays live.
- Missing or ambiguous `.hpi`, or a manifest lacking `Short-Name`/`Plugin-Version`, is a hard error naming the repo.
- The workflow `GITHUB_TOKEN` avoids unauthenticated rate limits.

## Testing
- Unit (`node --test`): manifest parsing, canonical JSON/signature output, render output, discover with mocked API.
- Integration (manual, documented): run a Jenkins container with the cert in `update-center-rootCAs/`, add the site URL,
  verify the signature and install a plugin. Signature compatibility is the highest risk and is checked here before publishing.

## Rollout (after approval of the plan)
1. Add topic `jenkins-plugin` to the two plugin repos.
2. Create the org repo `Hanon-Global-SW.github.io`, set secrets, enable Pages (source: GitHub Actions).
3. Push; run the workflow; verify with the Jenkins container.

## Risks
- Signature format mismatch → mitigated by the real-Jenkins integration test; fallback is generating with `jenkins-infra/update-center2`.
- Release assets lack versioned names → the URL points to the specific release tag, so it stays immutable.
