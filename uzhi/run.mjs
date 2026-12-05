// One run: check settings, rebuild the definition, pull from Tally into JSON files, send them, log it.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { sendAll } from './send.mjs';

const here = new URL('.', import.meta.url);
const root = new URL('..', here);
const settings = JSON.parse(fs.readFileSync(new URL('uzhi-settings.json', here), 'utf-8'));
const rules = JSON.parse(fs.readFileSync(new URL('rules-u134.json', here), 'utf-8'));
const logDir = new URL('logs/', here); fs.mkdirSync(logDir, { recursive: true });
const logFile = new URL(`run-${new Date().toISOString().slice(0, 10)}.txt`, logDir);
const log = (m) => { const line = `[${new Date().toLocaleString()}] ${m}`; console.log(line); fs.appendFileSync(logFile, line + '\r\n'); };

const required = ['appUrl', 'machineKeyVariable', 'company', 'fromDate', 'toDate', 'tallyServer', 'tallyPort'];
const missing = required.filter((k) => String(settings[k] ?? '').trim() === '');
if (missing.length) { log(`Not run. Fill these in uzhi/uzhi-settings.json: ${missing.join(', ')}`); process.exit(1); }
const key = process.env[settings.machineKeyVariable];
if (!key) { log(`Not run. Windows variable ${settings.machineKeyVariable} is empty (ask Code for the machine key; never type it in chat).`); process.exit(1); }
if (!settings.appUrl.startsWith('https://')) { log('Not run. appUrl must start with https://'); process.exit(1); }

async function once() {
  spawnSync(process.execPath, [new URL('build-definition.mjs', here).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { stdio: 'inherit' });
  const args = ['./dist/index.mjs',
    '--database-technology', 'json', '--tally-sync', 'full', '--tally-frequency', '0', '--tally-definition', 'uzhi/tally-export-uzhi.yaml',
    '--tally-server', settings.tallyServer, '--tally-port', String(settings.tallyPort),
    '--tally-company', settings.company, '--tally-fromdate', settings.fromDate, '--tally-todate', settings.toDate];
  const pull = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (pull.status !== 0) { log('Pull from Tally failed; see error-log.txt. Nothing sent.'); return; }
  const res = await sendAll({ dir: new URL('csv', root).pathname.replace(/^\/([A-Za-z]:)/, '$1'), settings, rules, key, log });
  log(`Run done: ${res.filter((r) => r.status === 'sent').length} sent, ${res.filter((r) => r.status === 'excluded').length} kept on PC, ${res.filter((r) => !['sent', 'excluded'].includes(r.status)).length} failed.`);
}

await once();
const every = Number(settings.repeatEveryMinutes);
if (every > 0) setInterval(once, every * 60000);
