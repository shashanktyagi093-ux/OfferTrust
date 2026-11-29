// Deletes the local demo database and private document store so the next
// `npm run dev` reseeds from scratch.
import { rmSync } from "node:fs";
import path from "node:path";

const target = path.join(process.cwd(), "var");
rmSync(target, { recursive: true, force: true });
console.log(`removed ${target}`);
