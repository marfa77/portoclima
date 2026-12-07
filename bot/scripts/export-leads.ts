/** Export all leads: npm run leads > leads.csv   (or: npm run leads -- --json) */
import { loadConfig } from "../src/config.ts";
import { Store } from "../src/db.ts";
import { CSV_HEADER, leadToCsvRow } from "../src/leads.ts";

const config = loadConfig();
const store = new Store(config.dbPath);
const leads = store.listLeads();
if (process.argv.includes("--json")) {
  process.stdout.write(JSON.stringify(leads, null, 2) + "\n");
} else {
  process.stdout.write("﻿" + [CSV_HEADER, ...leads.map(leadToCsvRow)].join("\n") + "\n");
}
console.error(`${leads.length} lead(s)`);
store.close();
