// Sélecteurs purs : filtres et agrégats.
// Isolés du JSX pour être testables directement par `node --test`.

import { normalize } from './format.js';
import { computeTotals } from './money.js';

/** CL-4 — recherche client sur nom, contact, téléphone, e-mail et ville. */
export function filterClients(clients, query) {
  const q = normalize(query);
  if (!q) return clients;
  return clients.filter((c) =>
    [c.name, c.contactName, c.phone, c.email, c.city].some((field) => normalize(field).includes(q)),
  );
}

/** Filtre des devis / factures par statut et recherche libre. */
export function filterDocuments(documents, { query, status, clientName }) {
  const q = normalize(query);
  return documents.filter((doc) => {
    if (status && status !== 'tous' && doc.status !== status) return false;
    if (!q) return true;
    return [doc.number, clientName(doc.clientId), doc.notes]
      .some((field) => normalize(field).includes(q));
  });
}

/** HI-2 — filtres du journal. */
export function filterHistory(history, { action, entity }) {
  return history.filter((h) => {
    if (action !== 'toutes' && h.action !== action) return false;
    if (entity !== 'toutes' && h.entity !== entity) return false;
    return true;
  });
}

/** TB-2 — statistiques principales du tableau de bord. */
export function computeStats(db) {
  const total = (doc) => computeTotals(doc).total;

  const paid = db.invoices.filter((i) => i.status === 'payee');
  const pending = db.invoices.filter((i) => i.status === 'envoyee' || i.status === 'en_attente');
  const openQuotes = db.quotes.filter((q) => q.status === 'brouillon' || q.status === 'envoye');

  return {
    revenue: paid.reduce((sum, i) => sum + total(i), 0),
    paidCount: paid.length,
    pending: pending.reduce((sum, i) => sum + total(i), 0),
    pendingCount: pending.length,
    openQuotes: openQuotes.length,
    openQuotesValue: openQuotes.reduce((sum, q) => sum + total(q), 0),
    clients: db.clients.length,
  };
}
