// Operator batch convenience only: developers submit one self-contained .mcx.
import { readFile, readdir, writeFile } from 'node:fs/promises';
const entries = await readdir(new URL('../plugins/', import.meta.url), { withFileTypes: true });
const ids = entries.filter(entry => entry.isDirectory() && entry.name !== 'packed' && entry.name !== 'yts').map(entry => entry.name).sort();
const plugins = [];
for (const id of ids) {
  const manifest = JSON.parse(await readFile(new URL('../plugins/'+id+'/plugin.json', import.meta.url), 'utf8'));
  plugins.push({package_path:'../plugins/packed/'+id+'-'+manifest.version+'-store.mcx'});
}
await writeFile(new URL('../catalog/store-publication.json',import.meta.url),JSON.stringify({schema_version:1,plugins},null,2)+'\n');
console.log(`Prepared ${plugins.length} archive-only publication inputs. Metadata and images must come from each .mcx. No remote writes.`);
