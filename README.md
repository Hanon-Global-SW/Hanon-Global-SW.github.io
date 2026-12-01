# Hanon Global SW Jenkins Update Site

Signed Jenkins Update Site for Hanon Global SW plugins, published to
<https://hanon-global-sw.github.io/>.

## Use it in Jenkins

1. Download `hanon-update-center.crt` from the site and place it in `$JENKINS_HOME/update-center-rootCAs/`.
2. *Manage Jenkins → Plugins → Advanced settings → Update Site*: set the URL to
   `https://hanon-global-sw.github.io/update-center.json`, then *Check now*.

## How it works

`scripts/build.mjs` lists public repos in `Hanon-Global-SW` with topic `jenkins-plugin`, downloads the single
`.hpi` asset of each latest release, reads its manifest, writes a signed `update-center.json` and `index.html`
into `dist/`, and the workflow deploys `dist/` to GitHub Pages (on push, daily, manually, or via
`repository_dispatch` type `plugin-released`).

## Add a plugin

Add the topic `jenkins-plugin` to the repo and publish a GitHub Release with exactly one `.hpi` asset.

## One-time signing setup

```bash
openssl genrsa -out key.pem 4096
openssl req -new -x509 -days 1825 -key key.pem -out cert.pem -subj "/CN=Hanon Global SW Update Center"
gh secret set UPDATE_CENTER_KEY  -R Hanon-Global-SW/Hanon-Global-SW.github.io < key.pem
gh secret set UPDATE_CENTER_CERT -R Hanon-Global-SW/Hanon-Global-SW.github.io < cert.pem
```

Keep `key.pem` out of git. Rotate before the certificate expires: generate a new pair, update both secrets,
and have admins replace the `.crt` in `update-center-rootCAs/`.

## Develop

```bash
npm ci && npm test
GITHUB_TOKEN=$(gh auth token) UPDATE_CENTER_KEY="$(cat key.pem)" UPDATE_CENTER_CERT="$(cat cert.pem)" npm run build
```
