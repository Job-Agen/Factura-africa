// Tests du noyau métier — exécutés par `npm test` (node --test).
// Chaque test cite l'exigence du PRD qu'il vérifie.

import test from 'node:test';
import assert from 'node:assert/strict';

import { computeTotals, formatXOF, lineAmount } from '../src/lib/money.js';
import { normalize, toWhatsAppNumber } from '../src/lib/format.js';
import { seedDB, emptyDB, newClient, newDocumentDraft } from '../src/lib/storage.js';
import { KIND, nextNumber, findDocument } from '../src/lib/documents.js';
import {
  saveClient, deleteClient, canDeleteClient,
  saveDocument, deleteDocument, duplicateDocument, convertQuoteToInvoice,
  setDocumentStatus, saveMomoAccount, deleteMomoAccount, logDownload, logShare,
} from '../src/lib/actions.js';
import { buildQRPayload } from '../src/lib/qr.js';
import { buildWhatsAppURL, buildShareMessage } from '../src/lib/share.js';
import { filterClients, computeStats, filterDocuments, filterHistory } from '../src/lib/selectors.js';
import { defaultAccount, MOMO_OPERATORS } from '../src/lib/mobileMoney.js';
import { toRGB, toHex, pdfPalette } from '../src/lib/theme.js';

const doc = (over = {}) => ({
  items: [{ id: 'l1', designation: 'Prestation', quantity: 2, unitPrice: 50000 }],
  discountRate: 0,
  taxRate: 0,
  ...over,
});

// --- DEV-1 / PDF-5 : calculs et format XOF -----------------------------------

test('DEV-1 — XOF sans décimale, séparateur de milliers', () => {
  assert.equal(formatXOF(1234567).replace(/ /g, ' '), '1 234 567 FCFA');
  assert.equal(formatXOF(0).replace(/ /g, ' '), '0 FCFA');
  assert.equal(formatXOF(999).replace(/ /g, ' '), '999 FCFA');
  assert.equal(formatXOF(1500.6).replace(/ /g, ' '), '1 501 FCFA', 'arrondi à l’entier');
  assert.equal(formatXOF(2000, { withCurrency: false }).replace(/ /g, ' '), '2 000');
});

test('PDF-5 — enchaînement sous-total → remise → taxe → total', () => {
  const totals = computeTotals(doc({ discountRate: 10, taxRate: 18 }));
  assert.equal(totals.subtotal, 100000);
  assert.equal(totals.discount, 10000);
  assert.equal(totals.taxable, 90000);
  assert.equal(totals.tax, 16200);
  assert.equal(totals.total, 106200);
});

test('PDF-5 — document vide : totaux à zéro, pas de NaN', () => {
  const totals = computeTotals({ items: [] });
  assert.equal(totals.subtotal, 0);
  assert.equal(totals.total, 0);
  assert.equal(lineAmount({}), 0);
});

// --- CL : clients ------------------------------------------------------------

test('CL-1 / CL-2 — création puis modification journalisées', () => {
  let db = emptyDB();
  const client = newClient({ name: 'Atelier Sodji' });

  db = saveClient(db, client);
  assert.equal(db.clients.length, 1);
  assert.equal(db.history[0].action, 'creation');
  assert.equal(db.history[0].entity, 'client');

  db = saveClient(db, { ...client, name: 'Atelier Sodji SARL' });
  assert.equal(db.clients.length, 1, 'pas de doublon à la modification');
  assert.equal(db.clients[0].name, 'Atelier Sodji SARL');
  assert.equal(db.history[0].action, 'modification');
});

test('CL-3 — suppression refusée si le client porte des documents', () => {
  const db = seedDB();
  const used = db.clients[0].id;

  const check = canDeleteClient(db, used);
  assert.equal(check.ok, false);
  assert.match(check.reason, /facture/);

  const after = deleteClient(db, used);
  assert.equal(after.clients.length, db.clients.length, 'le client reste en place');
});

test('CL-3 — suppression autorisée sans document rattaché', () => {
  let db = emptyDB();
  db = saveClient(db, newClient({ id: 'c-libre', name: 'Client libre' }));
  assert.equal(canDeleteClient(db, 'c-libre').ok, true);

  db = deleteClient(db, 'c-libre');
  assert.equal(db.clients.length, 0);
  assert.equal(db.history[0].action, 'suppression');
});

test('CL-4 — recherche insensible à la casse et aux accents', () => {
  const clients = [
    newClient({ name: 'Hôtel Ahoé', city: 'Lomé' }),
    newClient({ name: 'Boulangerie', city: 'Kara', phone: '+228 90 11 22 33' }),
  ];
  assert.equal(filterClients(clients, 'hotel').length, 1);
  assert.equal(filterClients(clients, 'LOME').length, 1);
  assert.equal(filterClients(clients, '9011').length, 0);
  assert.equal(filterClients(clients, '+228 90 11').length, 1);
  assert.equal(filterClients(clients, '').length, 2);
  assert.equal(normalize('Hôtel Ahoé'), 'hotel ahoe');
});

// --- DV / FA : numérotation, duplication, conversion, statuts ----------------

test('DV-1 / FA-1 — numérotation séquentielle par type', () => {
  const db = emptyDB();
  const q = nextNumber(db, KIND.QUOTE);
  const i = nextNumber(db, KIND.INVOICE);
  const year = new Date().getFullYear();

  assert.equal(q.number, `DEV-${year}-0001`);
  assert.equal(i.number, `FAC-${year}-0001`);
  assert.equal(q.counters.quote, 1);
  assert.equal(i.counters.invoice, 1);
});

test('Intégrité — un numéro supprimé n’est jamais réattribué', () => {
  let db = emptyDB();
  db = saveClient(db, newClient({ id: 'c1', name: 'Client' }));

  db = saveDocument(db, KIND.INVOICE, newDocumentDraft(KIND.INVOICE, { id: 'd1', clientId: 'c1' }));
  const first = findDocument(db, KIND.INVOICE, 'd1').number;

  db = deleteDocument(db, KIND.INVOICE, 'd1');
  db = saveDocument(db, KIND.INVOICE, newDocumentDraft(KIND.INVOICE, { id: 'd2', clientId: 'c1' }));
  const second = findDocument(db, KIND.INVOICE, 'd2').number;

  assert.notEqual(first, second);
  assert.equal(db.counters.invoice, 2);
});

test('DV-3 / FA-4 — duplication : nouveau numéro, brouillon, original intact', () => {
  const db = seedDB();
  const source = db.invoices.find((i) => i.status === 'payee');

  const { db: next, id } = duplicateDocument(db, KIND.INVOICE, source.id);
  const copy = findDocument(next, KIND.INVOICE, id);

  assert.notEqual(copy.number, source.number);
  assert.equal(copy.status, 'brouillon');
  assert.equal(copy.items.length, source.items.length);
  assert.notEqual(copy.items[0].id, source.items[0].id, 'lignes clonées, pas partagées');
  assert.equal(copy.sourceQuoteId, null);

  const original = findDocument(next, KIND.INVOICE, source.id);
  assert.equal(original.status, 'payee', 'original inchangé');
  assert.equal(next.history[0].action, 'duplication');
});

test('DV-5 — conversion devis → facture : lien réciproque et devis accepté', () => {
  const db = seedDB();
  const quote = db.quotes.find((q) => q.status === 'envoye');

  const { db: next, invoiceId, alreadyConverted } = convertQuoteToInvoice(db, quote.id);
  assert.equal(alreadyConverted, false);

  const invoice = findDocument(next, KIND.INVOICE, invoiceId);
  const updated = findDocument(next, KIND.QUOTE, quote.id);

  assert.equal(invoice.sourceQuoteId, quote.id);
  assert.equal(updated.convertedInvoiceId, invoice.id);
  assert.equal(updated.status, 'accepte');
  assert.equal(invoice.status, 'brouillon');
  assert.equal(invoice.clientId, quote.clientId);
  assert.equal(invoice.discountRate, quote.discountRate);
  assert.equal(
    computeTotals(invoice).total,
    computeTotals(quote).total,
    'montants identiques après conversion',
  );
});

test('DV-5 — une conversion déjà faite n’est pas rejouée', () => {
  const db = seedDB();
  const quote = db.quotes.find((q) => q.convertedInvoiceId);

  const { db: next, invoiceId, alreadyConverted } = convertQuoteToInvoice(db, quote.id);
  assert.equal(alreadyConverted, true);
  assert.equal(invoiceId, quote.convertedInvoiceId);
  assert.equal(next.invoices.length, db.invoices.length, 'aucune facture supplémentaire');
});

test('FA-3 — changement de statut journalisé avec ancienne et nouvelle valeur', () => {
  const db = seedDB();
  const invoice = db.invoices.find((i) => i.status === 'envoyee');

  const next = setDocumentStatus(db, KIND.INVOICE, invoice.id, 'payee');
  assert.equal(findDocument(next, KIND.INVOICE, invoice.id).status, 'payee');

  const entry = next.history[0];
  assert.equal(entry.action, 'changement_statut');
  assert.equal(entry.detail, 'Envoyée → Payée');
});

test('FA-3 — les quatre statuts de facture sont acceptés', () => {
  const db = seedDB();
  const invoice = db.invoices[0];
  for (const status of ['brouillon', 'envoyee', 'payee', 'en_attente']) {
    const next = setDocumentStatus(db, KIND.INVOICE, invoice.id, status);
    assert.equal(findDocument(next, KIND.INVOICE, invoice.id).status, status);
  }
});

test('DV-4 — suppression d’un devis converti dénoue le lien de la facture', () => {
  const db = seedDB();
  const quote = db.quotes.find((q) => q.convertedInvoiceId);

  const next = deleteDocument(db, KIND.QUOTE, quote.id);
  const invoice = findDocument(next, KIND.INVOICE, quote.convertedInvoiceId);

  assert.equal(findDocument(next, KIND.QUOTE, quote.id), null);
  assert.equal(invoice.sourceQuoteId, null, 'pas de référence morte');
});

// --- MM : Mobile Money -------------------------------------------------------

test('MM-1 — les quatre opérateurs du MVP sont présents', () => {
  const ids = MOMO_OPERATORS.map((o) => o.id);
  assert.deepEqual(ids, ['orange', 'mtn', 'moov', 'airtel']);
});

test('MM-2 — plusieurs comptes, un seul par défaut', () => {
  let db = emptyDB();
  db = saveMomoAccount(db, { id: 'a', operator: 'orange', number: '+228 90 00 00 01', isDefault: true });
  db = saveMomoAccount(db, { id: 'b', operator: 'mtn', number: '+228 90 00 00 02', isDefault: false });
  assert.equal(db.company.momoAccounts.length, 2);
  assert.equal(defaultAccount(db.company.momoAccounts).id, 'a');

  db = saveMomoAccount(db, { id: 'b', operator: 'mtn', number: '+228 90 00 00 02', isDefault: true });
  assert.equal(db.company.momoAccounts.filter((x) => x.isDefault).length, 1);
  assert.equal(defaultAccount(db.company.momoAccounts).id, 'b');

  db = deleteMomoAccount(db, 'b');
  assert.equal(db.company.momoAccounts.length, 1);
  assert.equal(defaultAccount(db.company.momoAccounts).isDefault, true, 'un défaut est réattribué');
});

// --- QR-2 --------------------------------------------------------------------

test('QR-2 — la charge utile porte les informations essentielles', () => {
  const db = seedDB();
  const invoice = db.invoices[0];
  const client = db.clients.find((c) => c.id === invoice.clientId);
  const payload = buildQRPayload({ kind: KIND.INVOICE, doc: invoice, client, company: db.company });

  assert.match(payload, new RegExp(`FACTURE ${invoice.number}`));
  assert.match(payload, /Kodjo Digital Services/);
  assert.match(payload, new RegExp(client.name));
  assert.match(payload, /Montant: .*FCFA/);
  assert.match(payload, /Echeance:/);
  assert.match(payload, /Orange Money/);
  assert.match(payload, /\+228 90 12 34 56/);
});

// --- PA : partage ------------------------------------------------------------

test('PA-2 — lien WhatsApp pré-rempli avec le numéro du client', () => {
  const db = seedDB();
  const invoice = db.invoices[0];
  const client = db.clients.find((c) => c.id === invoice.clientId);
  const url = buildWhatsAppURL({ kind: KIND.INVOICE, doc: invoice, client, company: db.company });

  assert.ok(url.startsWith(`https://wa.me/${toWhatsAppNumber(client.phone)}?text=`));

  const message = buildShareMessage({ kind: KIND.INVOICE, doc: invoice, client, company: db.company });
  assert.match(message, new RegExp(invoice.number));
  assert.match(message, /Montant :/);
  assert.match(message, /Orange Money/);
});

test('PA-2 — sans téléphone client, le lien reste valide', () => {
  const db = seedDB();
  const invoice = db.invoices[0];
  const url = buildWhatsAppURL({ kind: KIND.INVOICE, doc: invoice, client: { name: 'X' }, company: db.company });
  assert.ok(url.startsWith('https://wa.me/?text='));
});

// --- HI : journal ------------------------------------------------------------

test('HI-1 — les cinq actions du PRD sont journalisées', () => {
  let db = emptyDB();
  db = saveClient(db, newClient({ id: 'c1', name: 'Client' }));                       // creation
  db = saveClient(db, { ...db.clients[0], name: 'Client modifié' });                  // modification
  db = saveDocument(db, KIND.INVOICE, newDocumentDraft(KIND.INVOICE, { id: 'd1', clientId: 'c1' }));
  const invoice = findDocument(db, KIND.INVOICE, 'd1');
  db = logDownload(db, KIND.INVOICE, invoice);                                        // telechargement
  db = logShare(db, KIND.INVOICE, invoice);                                           // partage
  db = deleteDocument(db, KIND.INVOICE, 'd1');                                        // suppression

  const actions = new Set(db.history.map((h) => h.action));
  for (const expected of ['creation', 'modification', 'suppression', 'telechargement', 'partage']) {
    assert.ok(actions.has(expected), `action « ${expected} » absente du journal`);
  }
});

test('HI-3 — chaque mutation produit exactement une entrée (sauf conversion : deux)', () => {
  let db = emptyDB();
  const before = db.history.length;

  db = saveClient(db, newClient({ id: 'c1', name: 'Client' }));
  assert.equal(db.history.length, before + 1);

  db = saveDocument(db, KIND.QUOTE, newDocumentDraft(KIND.QUOTE, { id: 'q1', clientId: 'c1' }));
  assert.equal(db.history.length, before + 2);

  db = convertQuoteToInvoice(db, 'q1').db;
  assert.equal(db.history.length, before + 4, 'conversion : une entrée devis + une entrée facture');
});

test('HI-2 — le journal est antéchronologique', () => {
  const db = seedDB();
  const dates = db.history.map((h) => new Date(h.at).getTime());
  const sorted = [...dates].sort((a, b) => b - a);
  assert.deepEqual(dates, sorted);
});

// --- Thème : les rendus non-CSS suivent les tokens ---------------------------

test('Thème — conversion des couleurs de tokens vers RGB', () => {
  assert.deepEqual(toRGB('#0e7c66'), [14, 124, 102]);
  assert.deepEqual(toRGB('#fff'), [255, 255, 255]);
  assert.deepEqual(toRGB('rgb(16, 24, 40)'), [16, 24, 40]);
  assert.deepEqual(toRGB('rgba(16, 24, 40, 0.5)'), [16, 24, 40]);
  assert.equal(toHex('rgb(14, 124, 102)'), '#0e7c66');
});

test('Thème — la palette du PDF est complète et exploitable par jsPDF', () => {
  const palette = pdfPalette();
  for (const key of ['primary', 'ink', 'muted', 'line', 'zebra', 'accent', 'onPrimary']) {
    const value = palette[key];
    assert.ok(Array.isArray(value) && value.length === 3, `${key} n’est pas un triplet RGB`);
    value.forEach((n) => assert.ok(Number.isInteger(n) && n >= 0 && n <= 255, `${key} hors bornes`));
  }
});

// --- TB-2 : statistiques -----------------------------------------------------

test('TB-2 — statistiques calculées depuis les données réelles', () => {
  const db = seedDB();
  const stats = computeStats(db);

  const paid = db.invoices.filter((i) => i.status === 'payee');
  const pending = db.invoices.filter((i) => i.status === 'envoyee' || i.status === 'en_attente');

  assert.equal(stats.paidCount, paid.length);
  assert.equal(stats.revenue, paid.reduce((s, i) => s + computeTotals(i).total, 0));
  assert.equal(stats.pendingCount, pending.length);
  assert.equal(stats.pending, pending.reduce((s, i) => s + computeTotals(i).total, 0));
  assert.equal(stats.clients, db.clients.length);
  assert.equal(
    stats.openQuotes,
    db.quotes.filter((q) => q.status === 'brouillon' || q.status === 'envoye').length,
  );
});
