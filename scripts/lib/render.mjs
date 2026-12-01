const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function renderIndex(plugins, { siteUrl, generatedAt }) {
  const e = escapeHtml;
  const rows = plugins
    .map(
      (p) => `        <tr class="plugin">
          <td><a href="${e(p.repoUrl)}">${e(p.title)}</a><br><code>${e(p.name)}</code></td>
          <td>${e(p.version)}</td>
          <td>${e(p.requiredCore)}</td>
          <td><a href="${e(p.hpiUrl)}">.hpi</a></td>
        </tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Hanon Global SW — Jenkins Update Site</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header><h1>Hanon Global SW — Jenkins Update Site</h1></header>
  <main>
    <section>
      <h2>Use this update site</h2>
      <ol>
        <li>Download the <a href="hanon-update-center.crt">signing certificate</a> and copy it to <code>$JENKINS_HOME/update-center-rootCAs/</code> on your Jenkins controller.</li>
        <li>Go to <em>Manage Jenkins → Plugins → Advanced settings → Update Site</em> and set the URL to:<br><code>${e(siteUrl)}/update-center.json</code></li>
        <li>Press <em>Submit</em>, then <em>Check now</em>. The plugins below appear in the Plugin Manager.</li>
      </ol>
    </section>
    <section>
      <h2>Plugins</h2>
      <table>
        <thead><tr><th>Plugin</th><th>Version</th><th>Jenkins</th><th>Download</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
    </section>
  </main>
  <footer>Generated ${e(generatedAt)} · <a href="https://github.com/Hanon-Global-SW">github.com/Hanon-Global-SW</a></footer>
</body>
</html>
`;
}
