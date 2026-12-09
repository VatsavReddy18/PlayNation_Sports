import { randomUUID } from 'node:crypto';
import { insertContact, listContacts, updateContactStatus } from '../models/contactModel.js';

export function createContact(db, input) {
  const sanitized = {
    id: randomUUID(),
    name: input.name.replace(/[<>]/g, ''),
    email: input.email.trim().toLowerCase(),
    message: input.message.replace(/[<>]/g, '')
  };
  return insertContact(db, sanitized);
}

export function getContacts(db, { page, limit }) {
  return { ...listContacts(db, { limit, offset: (page - 1) * limit }), page, limit };
}

export function setContactStatus(db, id, status) {
  return updateContactStatus(db, id, status);
}
