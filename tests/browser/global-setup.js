import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

export async function setupE2eDatabase(databasePath) {
  await mkdir(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    phone TEXT, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','host','admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const passwordHash = await bcrypt.hash('phase08-admin-pass', 4);
  db.prepare('INSERT INTO users (id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
    .run('pw-admin-user', 'Playwright Administrator', 'playwright-admin@example.com', passwordHash, 'admin');
  db.close();
}
