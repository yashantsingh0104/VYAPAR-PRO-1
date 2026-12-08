import fs from 'node:fs';
import path from 'node:path';
import { createSeedDatabase, ensureIndustryWorkspaces, type DatabaseSchema } from './seed.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'vyaparpro.json');

let dbCache: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      const hasLegacySeedCatalog = parsed.products?.some((p) => p.productCode === 'VP-LED-100');
      if (!hasLegacySeedCatalog) {
        const added = ensureIndustryWorkspaces(parsed);
        dbCache = parsed;
        if (added) {
          saveDb(dbCache);
        }
        return dbCache;
      }
    }
  } catch (err) {
    console.error('Failed to load existing store, initializing fresh seed:', err);
  }

  dbCache = createSeedDatabase();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(nextDb?: DatabaseSchema): void {
  const data = nextDb || dbCache;
  if (!data) return;
  dbCache = data;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function nextId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
