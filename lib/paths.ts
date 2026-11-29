import path from "node:path";

export const DATA_DIR = path.resolve(
  /*turbopackIgnore: true*/ process.env.OFFERTRUST_DATA_DIR ||
    path.join(process.cwd(), "var"),
);
export const STORAGE_DIR = path.join(DATA_DIR, "storage");
export const DB_PATH = path.join(DATA_DIR, "offertrust.db");
export const FIXTURES_DIR = path.join(process.cwd(), "fixtures");
