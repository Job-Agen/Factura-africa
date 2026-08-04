// Numérotation, duplication et conversion devis → facture.

import { uid, todayISO, addDaysISO } from './format.js';

export const KIND = {
  QUOTE: 'devis',
  INVOICE: 'facture',
};

const PREFIX = { [KIND.QUOTE]: 'DEV', [KIND.INVOICE]: 'FAC' };
const COLLECTION = { [KIND.QUOTE]: 'quotes', [KIND.INVOICE]: 'invoices' };
const COUNTER = { [KIND.QUOTE]: 'quote', [KIND.INVOICE]: 'invoice' };

export const collectionOf = (kind) => COLLECTION[kind];
export const counterOf = (kind) => COUNTER[kind];

/**
 * Numéro suivant. Le compteur n'est jamais décrémenté : un numéro libéré par une
 * suppression n'est pas réattribué (exigence d'intégrité, PRD §5).
 */
export function nextNumber(db, kind) {
  const key = COUNTER[kind];
  const value = (Number(db.counters?.[key]) || 0) + 1;
  const number = `${PREFIX[kind]}-${new Date().getFullYear()}-${String(value).padStart(4, '0')}`;
  return { number, counters: { ...db.counters, [key]: value } };
}

export function documentsOf(db, kind) {
  return db[COLLECTION[kind]] || [];
}

export function findDocument(db, kind, id) {
  return documentsOf(db, kind).find((d) => d.id === id) || null;
}

/** Copie profonde des lignes : la duplication ne doit jamais partager de références. */
export function cloneItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({ ...item, id: uid('l') }));
}

/**
 * Copie d'un document (DV-3 / FA-4) : nouveau numéro, statut brouillon,
 * date d'émission du jour. L'original reste intact.
 */
export function buildDuplicate(db, kind, source) {
  const { number, counters } = nextNumber(db, kind);
  const now = new Date().toISOString();
  const issueDate = todayISO();
  const copy = {
    ...source,
    id: uid('d'),
    number,
    status: 'brouillon',
    issueDate,
    dueDate: addDaysISO(issueDate, kind === KIND.QUOTE ? 30 : 15),
    items: cloneItems(source.items),
    createdAt: now,
    updatedAt: now,
  };
  // Une copie ne conserve aucun lien de conversion.
  if (kind === KIND.QUOTE) copy.convertedInvoiceId = null;
  else copy.sourceQuoteId = null;

  return { copy, counters };
}

/**
 * Facture issue d'un devis (DV-5) : client, lignes, remise et taxe repris,
 * statut brouillon, lien réciproque posé par l'appelant.
 */
export function buildInvoiceFromQuote(db, quote) {
  const { number, counters } = nextNumber(db, KIND.INVOICE);
  const now = new Date().toISOString();
  const issueDate = todayISO();
  const invoice = {
    id: uid('d'),
    number,
    clientId: quote.clientId,
    issueDate,
    dueDate: addDaysISO(issueDate, 15),
    items: cloneItems(quote.items),
    discountRate: quote.discountRate || 0,
    taxRate: quote.taxRate || 0,
    notes: quote.notes || '',
    terms: quote.terms || '',
    status: 'brouillon',
    sourceQuoteId: quote.id,
    createdAt: now,
    updatedAt: now,
  };
  return { invoice, counters };
}
