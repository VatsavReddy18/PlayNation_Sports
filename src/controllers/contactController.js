import { contactSchema, contactStatusSchema } from '../validators/contactValidator.js';
import { createContact, getContacts, setContactStatus } from '../services/contactService.js';
import { contactCreatedView, contactsListView, contactUpdatedView } from '../views/contactView.js';
import { ApiError } from '../middlewares/errorHandler.js';
import { requireRole } from '../middlewares/auth.js';

function validate(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Please check the submitted fields.', result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })));
  return result.data;
}

export function submitContact(db, body) {
  const input = validate(contactSchema, body);
  return contactCreatedView(createContact(db, input));
}

export function listContactRequests(db, user, query) {
  requireRole(user, ['admin']);
  const page = Math.max(1, Math.min(100000, Number.parseInt(query.get('page') || '1', 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(query.get('limit') || '20', 10) || 20));
  return contactsListView(getContacts(db, { page, limit }));
}

export function updateContactRequest(db, user, id, body) {
  requireRole(user, ['admin']);
  const { status } = validate(contactStatusSchema, body);
  const contact = setContactStatus(db, id, status);
  if (!contact) throw new ApiError(404, 'CONTACT_NOT_FOUND', 'Contact request was not found.');
  return contactUpdatedView(contact);
}
