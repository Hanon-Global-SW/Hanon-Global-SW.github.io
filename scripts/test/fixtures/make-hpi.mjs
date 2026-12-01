import { zipSync, strToU8 } from 'fflate';

export function makeHpi(manifestText) {
  return zipSync({ 'META-INF/MANIFEST.MF': strToU8(manifestText) });
}
