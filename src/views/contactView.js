export const contactCreatedView = contact => ({ message: 'Request received. Our team will be in touch soon.', contact });
export const contactsListView = ({ rows, total, page, limit }) => ({ contacts: rows, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
export const contactUpdatedView = contact => ({ message: 'Contact request status updated.', contact });
