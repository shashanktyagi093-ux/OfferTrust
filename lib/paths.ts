import path from "node:path";

const defaultDataDir = process.env.VERCEL
  ? "/tmp/offertrust"
  : path.join(process.cwd(), "var");

/** Resolved filesystem root for SQLite and uploaded offer files. */
export const DATA_DIR = path.resolve(
  /*turbopackIgnore: true*/ process.env.OFFERTRUST_DATA_DIR || defaultDataDir,
);

/** Private directory for uploaded PDF/image offer binaries (outside public web roots). */
export const STORAGE_DIR = path.join(DATA_DIR, "storage");

/** Path to the SQLite database file. */
export const DB_PATH = path.join(DATA_DIR, "offertrust.db");

/** Baseline seeded fixture directory. */
export const FIXTURES_DIR = path.join(process.cwd(), "fixtures");
