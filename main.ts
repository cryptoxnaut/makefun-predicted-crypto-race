// Sandbox entrypoint: copies the predicted.gg bind receipt to the output dir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(here, 'PREDICTED.json'), path.join(out, 'PREDICTED.json'));
console.log('PREDICTED.json copied to', out);
