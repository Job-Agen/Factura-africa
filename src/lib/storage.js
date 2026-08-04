// Persistance et journal des actions.
//
// Tout passe par ce module : c'est le seul endroit qui connaît localStorage.
// Un basculement ultérieur vers un backend ne doit toucher que ce fichier.
//
// Règle centrale (HI-3) : `commit()` écrit la donnée ET l'entrée de journal
// dans la même opération. Aucune mutation métier ne doit modifier le state
// autrement qu'en passant par `commit()`.

import { uid, todayISO, addDaysISO } from './format.js';

export const STORAGE_KEY = 'factura-africa:v1';
export const DB_VERSION = 1;

export const QUOTE_STATUSES = ['brouillon', 'envoye', 'accepte', 'refuse'];
export const INVOICE_STATUSES = ['brouillon', 'envoyee', 'payee', 'en_attente'];

export const STATUS_LABELS = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  envoyee: 'Envoyée',
  accepte: 'Accepté',
  refuse: 'Refusé',
  payee: 'Payée',
  en_attente: 'En attente',
};

export const ACTION_LABELS = {
  creation: 'Création',
  modification: 'Modification',
  suppression: 'Suppression',
  telechargement: 'Téléchargement',
  partage: 'Partage',
  duplication: 'Duplication',
  conversion: 'Conversion',
  changement_statut: 'Changement de statut',
};

export const ENTITY_LABELS = {
  client: 'Client',
  devis: 'Devis',
  facture: 'Facture',
  entreprise: 'Entreprise',
};

// --- Journal -----------------------------------------------------------------

export function makeHistoryEntry({ action, entity, entityId, label, detail = '' }) {
  return {
    id: uid('h'),
    at: new Date().toISOString(),
    action,
    entity,
    entityId: entityId ?? null,
    label,
    detail,
  };
}

/**
 * Applique une mutation et journalise dans la même opération (HI-3).
 * @param {object} db
 * @param {(draft:object)=>object} mutate  retourne le nouveau db
 * @param {object|object[]|null} entries   entrée(s) de journal
 */
export function commit(db, mutate, entries) {
  const next = mutate(db);
  const list = entries ? (Array.isArray(entries) ? entries : [entries]) : [];
  const withLog = list.length
    ? { ...next, history: [...list.map(makeHistoryEntry), ...next.history] }
    : next;
  save(withLog);
  return withLog;
}

// --- Chargement / sauvegarde -------------------------------------------------

function hasStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function save(db) {
  if (!hasStorage()) return db;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    // Quota dépassé ou mode privé : l'application continue de fonctionner en mémoire.
    console.warn('Sauvegarde impossible :', err?.message || err);
  }
  return db;
}

export function load() {
  if (!hasStorage()) return seedDB();
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return seedDB();
  }
  if (!raw) return save(seedDB());
  try {
    const parsed = JSON.parse(raw);
    return migrate(parsed);
  } catch {
    // Données illisibles : on repart d'une base saine plutôt que de planter.
    return save(seedDB());
  }
}

export function reset() {
  const fresh = seedDB();
  return save(fresh);
}

/** Complète les champs absents pour qu'un ancien enregistrement reste exploitable. */
function migrate(db) {
  const base = emptyDB();
  const merged = {
    ...base,
    ...db,
    company: { ...base.company, ...(db.company || {}) },
    counters: { ...base.counters, ...(db.counters || {}) },
    clients: Array.isArray(db.clients) ? db.clients : [],
    quotes: Array.isArray(db.quotes) ? db.quotes : [],
    invoices: Array.isArray(db.invoices) ? db.invoices : [],
    history: Array.isArray(db.history) ? db.history : [],
  };
  merged.company.momoAccounts = Array.isArray(merged.company.momoAccounts)
    ? merged.company.momoAccounts
    : [];
  merged.version = DB_VERSION;
  return merged;
}

// --- Bases initiales ---------------------------------------------------------

export function emptyDB() {
  return {
    version: DB_VERSION,
    company: {
      name: '',
      legalForm: '',
      taxId: '',
      address: '',
      city: '',
      country: '',
      phone: '',
      email: '',
      website: '',
      logo: null,
      momoAccounts: [],
    },
    clients: [],
    quotes: [],
    invoices: [],
    history: [],
    counters: { quote: 0, invoice: 0 },
  };
}

/**
 * Jeu de démonstration : l'application doit être évaluable dès le premier
 * lancement (statistiques, activités récentes, PDF) sans saisie préalable.
 */
export function seedDB() {
  const year = new Date().getFullYear();
  const now = Date.now();
  const iso = (daysAgo) => new Date(now - daysAgo * 86400000).toISOString();
  const day = (daysAgo) => iso(daysAgo).slice(0, 10);

  const company = {
    name: 'Kodjo Digital Services',
    legalForm: 'SARL U',
    taxId: 'TG-2024-A-1187',
    address: '42 rue des Cocotiers, Tokoin',
    city: 'Lomé',
    country: 'Togo',
    phone: '+228 90 12 34 56',
    email: 'contact@kodjo-digital.tg',
    website: 'kodjo-digital.tg',
    logo: null,
    momoAccounts: [
      { id: uid('mm'), operator: 'orange', label: 'Compte principal', number: '+228 90 12 34 56', holder: 'Kodjo Digital Services', isDefault: true },
      { id: uid('mm'), operator: 'moov', label: 'Compte secondaire', number: '+228 96 55 21 08', holder: 'Kossi A. Kodjo', isDefault: false },
    ],
  };

  const clients = [
    { id: uid('c'), name: 'Boulangerie La Palme', contactName: 'Afi Mensah', phone: '+228 91 22 33 44', email: 'afi@lapalme.tg', address: '15 avenue de la Libération', city: 'Lomé', country: 'Togo', taxId: 'TG-2021-B-0455', notes: 'Paiement à 15 jours.', createdAt: iso(64), updatedAt: iso(64) },
    { id: uid('c'), name: 'Coopérative Agri-Sud', contactName: 'Yao Dossou', phone: '+228 92 88 10 07', email: 'contact@agrisud.tg', address: 'Route de Kpalimé, km 8', city: 'Kpalimé', country: 'Togo', taxId: '', notes: '', createdAt: iso(41), updatedAt: iso(41) },
    { id: uid('c'), name: 'Hôtel Ahoé', contactName: 'Rachelle Amegan', phone: '+228 93 45 67 89', email: 'direction@hotelahoe.tg', address: "Boulevard du 13 janvier", city: 'Lomé', country: 'Togo', taxId: 'TG-2019-H-0912', notes: 'Facturation mensuelle.', createdAt: iso(28), updatedAt: iso(12) },
    { id: uid('c'), name: 'Atelier Mécanique Sodji', contactName: 'Komi Sodji', phone: '+228 90 77 55 12', email: '', address: 'Zone industrielle', city: 'Kara', country: 'Togo', taxId: '', notes: '', createdAt: iso(9), updatedAt: iso(9) },
  ];

  const doc = (over) => ({
    id: uid('d'),
    clientId: clients[0].id,
    issueDate: day(10),
    dueDate: day(-20),
    items: [],
    discountRate: 0,
    taxRate: 0,
    notes: '',
    terms: 'Règlement par Mobile Money à réception.',
    createdAt: iso(10),
    updatedAt: iso(10),
    ...over,
  });

  const quotes = [
    doc({
      number: `DEV-${year}-0001`, clientId: clients[1].id, status: 'accepte',
      issueDate: day(38), dueDate: day(8), createdAt: iso(38), updatedAt: iso(30),
      items: [
        { id: uid('l'), designation: 'Site vitrine 5 pages', quantity: 1, unitPrice: 450000 },
        { id: uid('l'), designation: 'Séance photo produits', quantity: 2, unitPrice: 60000 },
      ],
      convertedInvoiceId: null,
    }),
    doc({
      number: `DEV-${year}-0002`, clientId: clients[2].id, status: 'envoye',
      issueDate: day(11), dueDate: day(-19), createdAt: iso(11), updatedAt: iso(11),
      items: [
        { id: uid('l'), designation: 'Refonte identité visuelle', quantity: 1, unitPrice: 320000 },
        { id: uid('l'), designation: 'Impression cartes de visite (lot 500)', quantity: 3, unitPrice: 35000 },
      ],
      discountRate: 5,
      convertedInvoiceId: null,
    }),
    doc({
      number: `DEV-${year}-0003`, clientId: clients[3].id, status: 'brouillon',
      issueDate: day(3), dueDate: day(-27), createdAt: iso(3), updatedAt: iso(3),
      items: [{ id: uid('l'), designation: 'Maintenance informatique — forfait trimestriel', quantity: 1, unitPrice: 180000 }],
      convertedInvoiceId: null,
    }),
  ];

  const invoices = [
    doc({
      number: `FAC-${year}-0001`, clientId: clients[0].id, status: 'payee',
      issueDate: day(52), dueDate: day(37), createdAt: iso(52), updatedAt: iso(35),
      items: [
        { id: uid('l'), designation: 'Community management — mars', quantity: 1, unitPrice: 150000 },
        { id: uid('l'), designation: 'Création de visuels', quantity: 8, unitPrice: 12500 },
      ],
      sourceQuoteId: null,
    }),
    doc({
      number: `FAC-${year}-0002`, clientId: clients[1].id, status: 'payee',
      issueDate: day(29), dueDate: day(14), createdAt: iso(29), updatedAt: iso(20),
      items: [
        { id: uid('l'), designation: 'Site vitrine 5 pages', quantity: 1, unitPrice: 450000 },
        { id: uid('l'), designation: 'Séance photo produits', quantity: 2, unitPrice: 60000 },
      ],
      sourceQuoteId: null,
    }),
    doc({
      number: `FAC-${year}-0003`, clientId: clients[2].id, status: 'envoyee',
      issueDate: day(13), dueDate: day(2), createdAt: iso(13), updatedAt: iso(13),
      items: [
        { id: uid('l'), designation: 'Hébergement et nom de domaine (12 mois)', quantity: 1, unitPrice: 95000 },
        { id: uid('l'), designation: 'Assistance technique', quantity: 6, unitPrice: 15000 },
      ],
      sourceQuoteId: null,
    }),
    doc({
      number: `FAC-${year}-0004`, clientId: clients[0].id, status: 'en_attente',
      issueDate: day(6), dueDate: day(-9), createdAt: iso(6), updatedAt: iso(6),
      items: [{ id: uid('l'), designation: 'Campagne publicitaire — avril', quantity: 1, unitPrice: 240000 }],
      sourceQuoteId: null,
    }),
  ];

  // Le devis 0001 a été converti en facture 0002 (cohérence du lien DV-5).
  quotes[0].convertedInvoiceId = invoices[1].id;
  invoices[1].sourceQuoteId = quotes[0].id;

  const entry = (daysAgo, action, entity, entityId, label, detail = '') => ({
    id: uid('h'), at: iso(daysAgo), action, entity, entityId, label, detail,
  });

  const history = [
    entry(2, 'partage', 'facture', invoices[3].id, `Facture ${invoices[3].number}`, 'Partagée via WhatsApp'),
    entry(3, 'creation', 'devis', quotes[2].id, `Devis ${quotes[2].number}`, ''),
    entry(6, 'creation', 'facture', invoices[3].id, `Facture ${invoices[3].number}`, ''),
    entry(9, 'creation', 'client', clients[3].id, clients[3].name, ''),
    entry(11, 'creation', 'devis', quotes[1].id, `Devis ${quotes[1].number}`, ''),
    entry(12, 'modification', 'client', clients[2].id, clients[2].name, ''),
    entry(13, 'telechargement', 'facture', invoices[2].id, `Facture ${invoices[2].number}`, 'PDF téléchargé'),
    entry(13, 'creation', 'facture', invoices[2].id, `Facture ${invoices[2].number}`, ''),
    entry(20, 'changement_statut', 'facture', invoices[1].id, `Facture ${invoices[1].number}`, 'Envoyée → Payée'),
    entry(29, 'conversion', 'devis', quotes[0].id, `Devis ${quotes[0].number}`, `Converti en facture ${invoices[1].number}`),
    entry(38, 'creation', 'devis', quotes[0].id, `Devis ${quotes[0].number}`, ''),
    entry(41, 'creation', 'client', clients[1].id, clients[1].name, ''),
    entry(64, 'creation', 'client', clients[0].id, clients[0].name, ''),
  ];

  return {
    version: DB_VERSION,
    company,
    clients,
    quotes,
    invoices,
    history,
    counters: { quote: 3, invoice: 4 },
  };
}

// --- Fabriques ---------------------------------------------------------------

export function newClient(over = {}) {
  const now = new Date().toISOString();
  return {
    id: uid('c'), name: '', contactName: '', phone: '', email: '',
    address: '', city: '', country: 'Togo', taxId: '', notes: '',
    createdAt: now, updatedAt: now, ...over,
  };
}

export function newLineItem(over = {}) {
  return { id: uid('l'), designation: '', quantity: 1, unitPrice: 0, ...over };
}

export function newDocumentDraft(kind, over = {}) {
  const now = new Date().toISOString();
  const issueDate = todayISO();
  return {
    id: uid('d'),
    number: '',
    clientId: '',
    issueDate,
    dueDate: addDaysISO(issueDate, kind === 'devis' ? 30 : 15),
    items: [newLineItem()],
    discountRate: 0,
    taxRate: 0,
    notes: '',
    terms: 'Règlement par Mobile Money à réception.',
    status: 'brouillon',
    createdAt: now,
    updatedAt: now,
    ...(kind === 'devis' ? { convertedInvoiceId: null } : { sourceQuoteId: null }),
    ...over,
  };
}
