import { unzipSync, strFromU8 } from 'fflate';

export function parseManifest(text) {
  const out = {};
  let key = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(' ') && key) {
      out[key] += line.slice(1);
      continue;
    }
    const i = line.indexOf(': ');
    if (i < 0) continue;
    key = line.slice(0, i);
    out[key] = line.slice(i + 2);
  }
  return out;
}

function parseDependencies(value) {
  if (!value) return [];
  return value.split(',').map((entry) => {
    const [spec, ...attrs] = entry.split(';');
    const [name, version] = spec.split(':');
    return { name, version, optional: attrs.includes('resolution:=optional') };
  });
}

export function readHpi(buf) {
  const files = unzipSync(buf, { filter: (f) => f.name === 'META-INF/MANIFEST.MF' });
  const raw = files['META-INF/MANIFEST.MF'];
  if (!raw) throw new Error('hpi has no META-INF/MANIFEST.MF');
  const m = parseManifest(strFromU8(raw));
  for (const required of ['Short-Name', 'Plugin-Version']) {
    if (!m[required]) throw new Error(`manifest is missing ${required}`);
  }
  return {
    name: m['Short-Name'],
    title: m['Long-Name'] || m['Short-Name'],
    version: m['Plugin-Version'],
    requiredCore: m['Jenkins-Version'] || m['Minimum-Jenkins-Version'],
    url: m.Url,
    developers: m['Plugin-Developers'] ? m['Plugin-Developers'].split(',').map((d) => d.trim()) : [],
    dependencies: parseDependencies(m['Plugin-Dependencies']),
  };
}
