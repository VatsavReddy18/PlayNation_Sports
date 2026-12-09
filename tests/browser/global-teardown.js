import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function cleanupE2eDatabase() {
  const databasePath = process.env.PLAYNATION_E2E_DB_FILE || join(tmpdir(), 'playnation-phase08-e2e', 'playnation.sqlite');
  await rm(join(databasePath, '..'), { recursive: true, force: true });
}
