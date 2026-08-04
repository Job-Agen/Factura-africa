// Mutations métier.
//
// Chaque fonction prend le db courant et renvoie le db suivant, en passant
// systématiquement par `commit()` pour que la donnée et l'entrée de journal
// soient écrites ensemble (HI-3). Aucun écran ne modifie le state directement.

import { commit } from './storage.js';
import {
  KIND, collectionOf, counterOf, nextNumber, findDocument,
  buildDuplicate, buildInvoiceFromQuote,
} from './documents.js';
import { STATUS_LABELS } from './storage.js';
import { uid } from './format.js';

const stamp = () => new Date().toISOString();
const docLabel = (kind, doc) => `${kind === KIND.QUOTE ? 'Devis' : 'Facture'} ${doc.number}`;

// --- Entreprise --------------------------------------------------------------

export function saveCompany(db, company) {
  return commit(
    db,
    (d) => ({ ...d, company: { ...d.company, ...company } }),
    { action: 'modification', entity: 'entreprise', entityId: null, label: company.name || "Informations de l'entreprise", detail: '' },
  );
}

// --- Comptes Mobile Money (MM-2) ---------------------------------------------

export function saveMomoAccount(db, account) {
  const isNew = !db.company.momoAccounts.some((a) => a.id === account.id);
  const entry = { ...account, id: account.id || uid('mm') };

  return commit(
    db,
    (d) => {
      let accounts = isNew
        ? [...d.company.momoAccounts, entry]
        : d.company.momoAccounts.map((a) => (a.id === entry.id ? entry : a));
      // Un seul compte par défaut : désigner un nouveau retire le précédent.
      if (entry.isDefault) {
        accounts = accounts.map((a) => ({ ...a, isDefault: a.id === entry.id }));
      } else if (!accounts.some((a) => a.isDefault) && accounts.length) {
        accounts = accounts.map((a, i) => ({ ...a, isDefault: i === 0 }));
      }
      return { ...d, company: { ...d.company, momoAccounts: accounts } };
    },
    { action: isNew ? 'creation' : 'modification', entity: 'entreprise', entityId: entry.id, label: `Compte Mobile Money — ${entry.label || entry.number}`, detail: '' },
  );
}

export function deleteMomoAccount(db, accountId) {
  const account = db.company.momoAccounts.find((a) => a.id === accountId);
  if (!account) return db;

  return commit(
    db,
    (d) => {
      let accounts = d.company.momoAccounts.filter((a) => a.id !== accountId);
      if (account.isDefault && accounts.length) {
        accounts = accounts.map((a, i) => ({ ...a, isDefault: i === 0 }));
      }
      return { ...d, company: { ...d.company, momoAccounts: accounts } };
    },
    { action: 'suppression', entity: 'entreprise', entityId: accountId, label: `Compte Mobile Money — ${account.label || account.number}`, detail: '' },
  );
}

// --- Clients (CL-1 à CL-3) ---------------------------------------------------

export function saveClient(db, client) {
  const isNew = !db.clients.some((c) => c.id === client.id);
  const record = { ...client, updatedAt: stamp() };

  return commit(
    db,
    (d) => ({
      ...d,
      clients: isNew ? [record, ...d.clients] : d.clients.map((c) => (c.id === record.id ? record : c)),
    }),
    { action: isNew ? 'creation' : 'modification', entity: 'client', entityId: record.id, label: record.name, detail: '' },
  );
}

/** Devis et factures rattachés à un client — bloque la suppression (CL-3). */
export function clientDocuments(db, clientId) {
  return {
    quotes: db.quotes.filter((q) => q.clientId === clientId),
    invoices: db.invoices.filter((i) => i.clientId === clientId),
  };
}

export function canDeleteClient(db, clientId) {
  const { quotes, invoices } = clientDocuments(db, clientId);
  const count = quotes.length + invoices.length;
  if (count === 0) return { ok: true, reason: '' };
  const parts = [];
  if (quotes.length) parts.push(`${quotes.length} devis`);
  if (invoices.length) parts.push(`${invoices.length} facture${invoices.length > 1 ? 's' : ''}`);
  return {
    ok: false,
    reason: `Ce client est rattaché à ${parts.join(' et ')}. Supprimez ou réaffectez ces documents avant de supprimer le client.`,
  };
}

export function deleteClient(db, clientId) {
  const client = db.clients.find((c) => c.id === clientId);
  if (!client) return db;
  if (!canDeleteClient(db, clientId).ok) return db;

  return commit(
    db,
    (d) => ({ ...d, clients: d.clients.filter((c) => c.id !== clientId) }),
    { action: 'suppression', entity: 'client', entityId: clientId, label: client.name, detail: '' },
  );
}

// --- Devis et factures (DV-1/2/4, FA-1/2) ------------------------------------

export function saveDocument(db, kind, doc) {
  const key = collectionOf(kind);
  const isNew = !db[key].some((d) => d.id === doc.id);

  if (isNew) {
    const { number, counters } = nextNumber(db, kind);
    const record = { ...doc, number: doc.number || number, updatedAt: stamp() };
    return commit(
      db,
      (d) => ({ ...d, [key]: [record, ...d[key]], counters }),
      { action: 'creation', entity: kind, entityId: record.id, label: docLabel(kind, record), detail: '' },
    );
  }

  const record = { ...doc, updatedAt: stamp() };
  return commit(
    db,
    (d) => ({ ...d, [key]: d[key].map((x) => (x.id === record.id ? record : x)) }),
    { action: 'modification', entity: kind, entityId: record.id, label: docLabel(kind, record), detail: '' },
  );
}

export function deleteDocument(db, kind, id) {
  const key = collectionOf(kind);
  const doc = findDocument(db, kind, id);
  if (!doc) return db;

  return commit(
    db,
    (d) => {
      const next = { ...d, [key]: d[key].filter((x) => x.id !== id) };
      // On dénoue le lien de conversion pour ne pas laisser de référence morte.
      if (kind === KIND.QUOTE) {
        next.invoices = next.invoices.map((inv) => (inv.sourceQuoteId === id ? { ...inv, sourceQuoteId: null } : inv));
      } else {
        next.quotes = next.quotes.map((q) => (q.convertedInvoiceId === id ? { ...q, convertedInvoiceId: null } : q));
      }
      return next;
    },
    { action: 'suppression', entity: kind, entityId: id, label: docLabel(kind, doc), detail: '' },
  );
}

/** DV-3 / FA-4 */
export function duplicateDocument(db, kind, id) {
  const source = findDocument(db, kind, id);
  if (!source) return { db, id: null };

  const key = collectionOf(kind);
  const { copy, counters } = buildDuplicate(db, kind, source);
  const next = commit(
    db,
    (d) => ({ ...d, [key]: [copy, ...d[key]], counters }),
    { action: 'duplication', entity: kind, entityId: copy.id, label: docLabel(kind, copy), detail: `Copie de ${source.number}` },
  );
  return { db: next, id: copy.id };
}

/**
 * DV-5 — conversion d'un devis en facture.
 * Une conversion déjà effectuée n'est pas rejouée : on renvoie la facture existante.
 */
export function convertQuoteToInvoice(db, quoteId) {
  const quote = findDocument(db, KIND.QUOTE, quoteId);
  if (!quote) return { db, invoiceId: null, alreadyConverted: false };

  if (quote.convertedInvoiceId && db.invoices.some((i) => i.id === quote.convertedInvoiceId)) {
    return { db, invoiceId: quote.convertedInvoiceId, alreadyConverted: true };
  }

  const { invoice, counters } = buildInvoiceFromQuote(db, quote);
  const next = commit(
    db,
    (d) => ({
      ...d,
      invoices: [invoice, ...d.invoices],
      quotes: d.quotes.map((q) =>
        q.id === quoteId
          ? { ...q, convertedInvoiceId: invoice.id, status: 'accepte', updatedAt: stamp() }
          : q,
      ),
      counters,
    }),
    [
      { action: 'conversion', entity: 'devis', entityId: quoteId, label: `Devis ${quote.number}`, detail: `Converti en facture ${invoice.number}` },
      { action: 'creation', entity: 'facture', entityId: invoice.id, label: `Facture ${invoice.number}`, detail: `Issue du devis ${quote.number}` },
    ],
  );
  return { db: next, invoiceId: invoice.id, alreadyConverted: false };
}

/** FA-3 — changement de statut, journalisé avec l'ancienne et la nouvelle valeur. */
export function setDocumentStatus(db, kind, id, status) {
  const key = collectionOf(kind);
  const doc = findDocument(db, kind, id);
  if (!doc || doc.status === status) return db;

  return commit(
    db,
    (d) => ({
      ...d,
      [key]: d[key].map((x) => (x.id === id ? { ...x, status, updatedAt: stamp() } : x)),
    }),
    {
      action: 'changement_statut',
      entity: kind,
      entityId: id,
      label: docLabel(kind, doc),
      detail: `${STATUS_LABELS[doc.status] || doc.status} → ${STATUS_LABELS[status] || status}`,
    },
  );
}

// --- Journalisation du partage (PA-1, PA-2) ----------------------------------

export function logDownload(db, kind, doc) {
  return commit(db, (d) => d, {
    action: 'telechargement', entity: kind, entityId: doc.id, label: docLabel(kind, doc), detail: 'PDF téléchargé',
  });
}

export function logShare(db, kind, doc, channel = 'WhatsApp') {
  return commit(db, (d) => d, {
    action: 'partage', entity: kind, entityId: doc.id, label: docLabel(kind, doc), detail: `Partagé via ${channel}`,
  });
}

export { counterOf };
