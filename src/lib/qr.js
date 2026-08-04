// Génération du QR Code (QR-1, QR-2).
//
// La charge utile est du texte lisible : scanné par n'importe quelle application
// d'appareil photo, elle affiche directement les informations de paiement.
// Le MVP n'encaisse rien — le QR transmet des coordonnées, il ne débite pas.

import QRCode from 'qrcode';
import { computeTotals, formatXOFPlain, CURRENCY } from './money.js';
import { formatDateShort } from './format.js';
import { defaultAccount, operatorName } from './mobileMoney.js';
import { KIND } from './documents.js';
import { qrColors } from './theme.js';

/** Contenu encodé dans le QR (QR-2). */
export function buildQRPayload({ kind, doc, client, company }) {
  const totals = computeTotals(doc);
  const account = defaultAccount(company?.momoAccounts);
  const title = kind === KIND.QUOTE ? 'DEVIS' : 'FACTURE';

  const lines = [
    `${title} ${doc.number}`,
    `Emetteur: ${company?.name || '—'}`,
    `Client: ${client?.name || '—'}`,
    `Montant: ${formatXOFPlain(totals.total)} (${CURRENCY})`,
    `Emission: ${formatDateShort(doc.issueDate)}`,
    `Echeance: ${formatDateShort(doc.dueDate)}`,
  ];

  if (account) {
    lines.push(`Paiement: ${operatorName(account.operator)}`);
    lines.push(`Numero: ${account.number}`);
    if (account.holder) lines.push(`Titulaire: ${account.holder}`);
  }
  if (company?.phone) lines.push(`Contact: ${company.phone}`);

  return lines.join('\n');
}

/** PNG en data-URL, utilisable à l'écran comme dans le PDF. */
export async function generateQRDataURL(payload, { width = 512, margin = 1 } = {}) {
  return QRCode.toDataURL(payload, {
    width,
    margin,
    errorCorrectionLevel: 'M',
    color: qrColors(),
  });
}

export async function documentQRDataURL(context, options) {
  return generateQRDataURL(buildQRPayload(context), options);
}
