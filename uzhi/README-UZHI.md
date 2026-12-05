# UZHI connector (on top of tally-database-loader)

Rulings: UZHI register U-132a, U-134. Reads Tally only, never writes. Author's code is unchanged; everything UZHI is in `uzhi/` and `run-uzhi.bat`.

## What leaves the Tally PC
- 26 tables (masters + vouchers), each with its own GUID or its parent's GUID, and AlterId.
- Kept on the PC (never exported): employees, pay heads, attendance types, and their voucher lines (`rules-u134.json`).
- Ledger bank details: bank name, holder, account number as XXXX + last 4. IFSC and SWIFT are not exported.
- Sent only over https to `<appUrl>/api/v1/engine/tally/ingest`, one JSON file per table, kind `tdl:<table>`, with the machine key as a Bearer header. A file is deleted after the app answers 2xx; on any failure it stays for the next run.

## Monday trial (owner, on the PC where Tally is open)
1. Install Node.js LTS from nodejs.org (one time).
2. Download this repo as ZIP (green Code button, branch `uzhi`), unzip, open the folder, run `npm install` once in a command window there.
3. In Tally: F1 Help > Settings > Connectivity: TallyPrime acts as Both/Server, port as you choose. Open the company.
4. Fill `uzhi/uzhi-settings.json`: app address, the name of the Windows variable that holds the machine key, company name exactly as in Tally, from and to dates (YYYY-MM-DD), Tally server (localhost on the same PC) and port, repeat minutes (blank = run once).
5. Put the machine key in that Windows variable (Code gives it; never in chat).
6. Double-click `run-uzhi.bat`. The log is in `uzhi/logs/`.
7. Windows firewall: do not allow the Tally port from the network.

Until Code adds the machine key and the `tdl:` kinds to the ingest route, the app will answer with an error and the files stay on the PC: that run still proves the Tally pull works.

## Check
`node --test uzhi/test/uzhi.test.mjs` (FAKE data only).
