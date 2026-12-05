// Sends each JSON file the loader wrote in ./csv to the UZHI app, after applying U-134 again
// (belt and braces), and deletes a file only when the app confirms it. Reads Tally never; writes Tally never.
import fs from 'node:fs';
import path from 'node:path';

export function maskValue(v, rules) {
  const s = String(v ?? '').replace(/\s/g, '');
  if (s === '') return '';
  return rules.maskPrefix + s.slice(-rules.maskKeepLastDigits);
}

export function cleanRows(table, rows, rules) {
  const drop = rules.removedFields[table] || [];
  const mask = rules.maskedFields[table] || [];
  return rows.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) {
      if (drop.includes(k)) continue;
      o[k] = mask.includes(k) ? maskValue(v, rules) : v;
    }
    return o;
  });
}

export async function sendAll({ dir, settings, rules, key, post = fetch, log = console.log }) {
  const result = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const table = path.basename(file, '.json');
    const full = path.join(dir, file);
    if (rules.excludedTables.includes(table)) { fs.unlinkSync(full); log(`${table}: kept on this PC (U-134), file deleted`); result.push({ table, status: 'excluded' }); continue; }
    const rows = cleanRows(table, JSON.parse(fs.readFileSync(full, 'utf-8').replace(/^﻿/, '')), rules);
    const form = new FormData();
    form.append('kind', `tdl:${table}`);
    form.append('file', new Blob([JSON.stringify(rows)], { type: 'application/json' }), file);
    let status = 0;
    try {
      const res = await post(`${settings.appUrl.replace(/\/$/, '')}/api/v1/engine/tally/ingest`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
      status = res.status;
    } catch (e) { log(`${table}: not sent (${e.message}); file kept for the next run`); result.push({ table, rows: rows.length, status: 'error' }); continue; }
    if (status >= 200 && status < 300) { fs.unlinkSync(full); log(`${table}: ${rows.length} rows sent, file deleted`); result.push({ table, rows: rows.length, status: 'sent' }); }
    else { log(`${table}: app answered ${status}; file kept for the next run`); result.push({ table, rows: rows.length, status }); }
  }
  return result;
}
