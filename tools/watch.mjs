import { watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
let timer, running = false, pending = false;
function build() {
  if (running) { pending = true; return; }
  running = true;
  const child = spawn(process.execPath, ['tools/build.mjs'], {cwd:root, stdio:'inherit'});
  child.on('exit', () => { running = false; if (pending) { pending = false; build(); } });
  child.on('error', e => { running = false; console.error(e); });
}
function changed() { clearTimeout(timer); timer = setTimeout(build, 500); }
const sources = new Set(['app.tpl.html','parts.json','js/config.js','js/data.js','js/i18n.js','css/app.css','css/near.css','tools/build.mjs']);
for (const dir of ['.', 'js', 'css', 'tools', 'src/app']) {
  watch(join(root,dir), (event,name) => {
    if (!name) return;
    if (dir === 'src/app' ? name.endsWith('.js') : sources.has(dir === '.' ? name : dir+'/'+name)) changed();
  });
}
console.log('NEAR: watching source files');
build();
