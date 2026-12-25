// Decode the OG link-preview PNG from its base64 text form.
// The repo is pushed via a UTF-8-only snapshot tool, so the binary PNG
// cannot be committed directly; scripts/og-image.png.b64 is the source of
// truth and this script materialises public/og-image.png before each build.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b64 = readFileSync(join(root, 'public', '../scripts/og-image.png.b64'), 'utf8');
const png = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
writeFileSync(join(root, 'public', 'og-image.png'), png);
console.log(`og-image.png written (${png.length} bytes)`);
