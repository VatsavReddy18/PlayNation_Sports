export function initializeContactModel(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS contact_requests (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'contacted', 'closed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  ); CREATE INDEX IF NOT EXISTS contact_requests_created_at ON contact_requests(created_at DESC);`);
}

export function insertContact(db, contact) {
  db.prepare('INSERT INTO contact_requests (id, name, email, message) VALUES (?, ?, ?, ?)')
    .run(contact.id, contact.name, contact.email, contact.message);
  return db.prepare('SELECT id, name, email, message, status, created_at AS createdAt FROM contact_requests WHERE id = ?').get(contact.id);
}

export function listContacts(db, { limit, offset }) {
  const rows = db.prepare('SELECT id, name, email, message, status, created_at AS createdAt FROM contact_requests ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?').all(limit, offset);
  const total = db.prepare('SELECT COUNT(*) AS total FROM contact_requests').get().total;
  return { rows, total };
}

export function updateContactStatus(db, id, status) {
  const result = db.prepare('UPDATE contact_requests SET status = ? WHERE id = ?').run(status, id);
  return result.changes ? db.prepare('SELECT id, name, email, message, status, created_at AS createdAt FROM contact_requests WHERE id = ?').get(id) : null;
}
