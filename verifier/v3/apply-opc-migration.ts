import { readFile } from "node:fs/promises";
import { getDb } from "../../api/queries/connection";

const file = new URL("../../db/migrations/0001_curious_brood.sql", import.meta.url);
const source = await readFile(file, "utf8");
const statements = source.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean);
if (statements.length !== 11 || statements.some(item => !item.includes("opc_"))) throw new Error("Refusing unexpected migration content");
for (const statement of statements) {
  await getDb().execute(statement);
  console.log(`applied: ${statement.split(/\s+/).slice(0, 3).join(" ")}`);
}
console.log(`OPC-only additive migration applied: ${statements.length} statements; no existing table altered.`);
process.exit(0);
