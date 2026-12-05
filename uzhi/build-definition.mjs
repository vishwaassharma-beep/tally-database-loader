// Builds uzhi/tally-export-uzhi.yaml from the author's incremental definition (it carries GUID and
// AlterId on every table), minus what U-134 keeps on the Tally PC. Re-run after pulling the author's updates.
import fs from 'node:fs';
import yaml from 'js-yaml';

export function applyRules(def, rules) {
  const out = {};
  for (const [section, tables] of Object.entries(def)) {
    if (!Array.isArray(tables)) { out[section] = tables; continue; }
    out[section] = tables
      .filter((t) => !rules.excludedTables.includes(t.name))
      .map((t) => {
        const drop = rules.removedFields[t.name] || [];
        const fields = (t.fields || []).filter((f) => !drop.includes(f.name));
        const copy = { ...t, fields };
        // cascade rules pointing at excluded tables are dropped too
        for (const k of ['cascade_update', 'cascade_delete']) {
          if (Array.isArray(t[k])) copy[k] = t[k].filter((c) => !rules.excludedTables.includes(c.table));
        }
        return copy;
      });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-definition.mjs')) {
  const here = new URL('.', import.meta.url);
  const rules = JSON.parse(fs.readFileSync(new URL('rules-u134.json', here), 'utf-8'));
  const src = yaml.load(fs.readFileSync(new URL('../tally-export-config-incremental.yaml', here), 'utf-8'));
  fs.writeFileSync(new URL('tally-export-uzhi.yaml', here), yaml.dump(applyRules(src, rules), { lineWidth: -1 }));
  console.log('Wrote uzhi/tally-export-uzhi.yaml');
}
