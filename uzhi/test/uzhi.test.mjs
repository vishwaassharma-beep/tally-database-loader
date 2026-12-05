import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { applyRules } from '../build-definition.mjs';
import { cleanRows, maskValue, sendAll } from '../send.mjs';

const rules = JSON.parse(fs.readFileSync(new URL('../rules-u134.json', import.meta.url), 'utf-8'));
const def = yaml.load(fs.readFileSync(new URL('../../tally-export-config-incremental.yaml', import.meta.url), 'utf-8'));

test('payroll tables never reach the export definition', () => {
  const out = applyRules(def, rules);
  const names = [...out.master, ...out.transaction].map((t) => t.name);
  for (const t of rules.excludedTables) assert.ok(!names.includes(t), t);
  assert.ok(names.includes('mst_ledger') && names.includes('trn_voucher'));
});

test('IFSC and SWIFT are removed from the ledger definition; every table keeps its own GUID or the GUID of its parent', () => {
  const out = applyRules(def, rules);
  const ledger = out.master.find((t) => t.name === 'mst_ledger');
  const f = ledger.fields.map((x) => x.name);
  assert.ok(!f.includes('bank_ifsc') && !f.includes('bank_swift'));
  for (const t of [...out.master, ...out.transaction]) assert.ok(t.fields.some((x) => x.name === 'guid' || x.name.startsWith('_')), `${t.name} has no guid`);
});

test('account number keeps only last 4 digits', () => {
  assert.equal(maskValue('1234 5678 9012 4417', rules), 'XXXX4417');
  assert.equal(maskValue('', rules), '');
  const [r] = cleanRows('mst_ledger', [{ name: 'FAKE Bank A/c', bank_account_number: '000111222333', bank_ifsc: 'FAKE0001', bank_name: 'FAKE Bank' }], rules);
  assert.deepEqual(r, { name: 'FAKE Bank A/c', bank_account_number: 'XXXX2333', bank_name: 'FAKE Bank' });
});

test('send: excluded file deleted unsent; sent file deleted only on 2xx; failure keeps file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uzhi-'));
  fs.writeFileSync(path.join(dir, 'mst_employee.json'), '﻿[{"name":"FAKE Person","aadhar":"0000"}]');
  fs.writeFileSync(path.join(dir, 'mst_ledger.json'), '﻿[{"name":"FAKE Ledger","bank_account_number":"9999888877776666"}]');
  fs.writeFileSync(path.join(dir, 'trn_voucher.json'), '[{"guid":"FAKE-G1"}]');
  const sentBodies = [];
  const post = async (url, opts) => {
    const file = opts.body.get('file'); sentBodies.push({ url, kind: opts.body.get('kind'), auth: opts.headers.Authorization, text: await file.text() });
    return { status: opts.body.get('kind') === 'tdl:trn_voucher' ? 500 : 200 };
  };
  const res = await sendAll({ dir, settings: { appUrl: 'https://fake.example/' }, rules, key: 'FAKE-KEY', post, log: () => {} });
  assert.ok(!fs.existsSync(path.join(dir, 'mst_employee.json')));
  assert.ok(!fs.existsSync(path.join(dir, 'mst_ledger.json')));
  assert.ok(fs.existsSync(path.join(dir, 'trn_voucher.json')));
  assert.equal(sentBodies.length, 2);
  assert.ok(sentBodies.every((b) => !b.text.includes('FAKE Person')));
  const ledger = sentBodies.find((b) => b.kind === 'tdl:mst_ledger');
  assert.equal(ledger.url, 'https://fake.example/api/v1/engine/tally/ingest');
  assert.ok(ledger.text.includes('XXXX6666') && !ledger.text.includes('9999888877776666'));
  assert.equal(res.find((r) => r.table === 'trn_voucher').status, 500);
});
