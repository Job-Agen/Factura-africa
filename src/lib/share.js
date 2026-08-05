// Partage : téléchargement du PDF et envoi WhatsApp (PA-1, PA-2).

import { computeTotals, formatXOFPlain } from './money.js';
import { formatDateShort, toWhatsAppNumber } from './format.js';
import { defaultAccount, operatorName } from './mobileMoney.js';
import { KIND } from './documents.js';

/** Message pré-rempli envoyé au client (PA-2). */
export function buildShareMessage({ kind, doc, client, company }) {
  const totals = computeTotals(doc);
  const account = defaultAccount(company?.momoAccounts);
  const isQuote = kind === KIND.QUOTE;

  const lines = [
    `Bonjour ${client?.contactName || client?.name || ''},`.trim(),
    '',
    isQuote
      ? `Voici notre devis ${doc.number}.`
      : `Voici votre facture ${doc.number}.`,
    `Montant : ${formatXOFPlain(totals.total)}`,
    isQuote
      ? `Valable jusqu'au ${formatDateShort(doc.dueDate)}`
      : `Échéance : ${formatDateShort(doc.dueDate)}`,
  ];

  if (!isQuote && account) {
    lines.push('', 'Paiement Mobile Money :', `${operatorName(account.operator)} — ${account.number}`);
    if (account.holder) lines.push(`Titulaire : ${account.holder}`);
  }

  lines.push('', `${company?.name || ''}`.trim());
  if (company?.phone) lines.push(company.phone);

  return lines.join('\n').trim();
}

/** Lien wa.me — pré-rempli avec le numéro du client s'il est renseigné. */
export function buildWhatsAppURL(context) {
  const number = toWhatsAppNumber(context.client?.phone);
  const text = encodeURIComponent(buildShareMessage(context));
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
}

/** Ouvre WhatsApp dans un nouvel onglet. */
export function shareOnWhatsApp(context) {
  const url = buildWhatsAppURL(context);
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return url;
}

/** Le navigateur sait-il partager un fichier ? (vrai sur mobile, faux sur la plupart des postes fixes) */
export function canShareFile(file) {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export class ShareCancelled extends Error {}

/**
 * PA-3 — partage du document.
 *
 * Quand le navigateur sait joindre un fichier, le client reçoit le PDF lui-même
 * dans WhatsApp. Sinon, repli sur `wa.me`, qui n'accepte que du texte (PA-2).
 * Renvoie le canal utilisé, pour le journal.
 */
export async function shareDocument(context, file) {
  const isQuote = context.kind === KIND.QUOTE;
  const label = `${isQuote ? 'Devis' : 'Facture'} ${context.doc.number}`;

  if (file && canShareFile(file)) {
    try {
      await navigator.share({
        files: [file],
        title: label,
        text: buildShareMessage(context),
      });
      return 'partage natif';
    } catch (err) {
      // L'utilisateur a fermé la feuille de partage : ne rien journaliser.
      if (err?.name === 'AbortError') throw new ShareCancelled();
      // Geste utilisateur expiré ou partage refusé : on retombe sur WhatsApp.
    }
  }

  shareOnWhatsApp(context);
  return 'WhatsApp';
}
