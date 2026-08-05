// Génération du PDF des devis et factures (PDF-1 à PDF-8).
//
// Un seul générateur sert les deux types de documents. Les montants viennent
// exclusivement de `computeTotals` : rien n'est recalculé ici (PDF-5).

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeTotals, formatXOFPlain, lineAmount, CURRENCY_LABEL } from './money.js';
import { formatDateShort } from './format.js';
import { operatorName, defaultAccount } from './mobileMoney.js';
import { STATUS_LABELS } from './storage.js';
import { KIND } from './documents.js';
import { buildQRPayload, generateQRDataURL } from './qr.js';
import { pdfPalette } from './theme.js';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15; // marge latérale

// Palette dérivée des tokens CSS : changer la charte dans styles/tokens.css
// suffit à la répercuter sur les PDF, sans modifier ce fichier.
let COLOR = pdfPalette();

// Les polices standard PDF sont encodées WinAnsi : l'espace insécable n'y est
// pas représenté et sortirait en caractère parasite.
const ascii = (value) => String(value ?? '').replace(/ /g, ' ');

const money = (amount) => formatXOFPlain(amount);

function imageFormat(dataUrl) {
  const match = /^data:image\/(png|jpe?g|webp)/i.exec(String(dataUrl || ''));
  if (!match) return null;
  const kind = match[1].toLowerCase();
  if (kind === 'png') return 'PNG';
  if (kind === 'webp') return 'WEBP';
  return 'JPEG';
}

function initials(name) {
  return ascii(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || 'FA';
}

/** Bloc logo : image si disponible, monogramme sinon — jamais de vide (PDF-1). */
function drawLogo(pdf, company, x, y, size) {
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(x, y, size, size, 2, 2, 'F');

  const format = imageFormat(company?.logo);
  if (format) {
    try {
      pdf.addImage(company.logo, format, x + 1.5, y + 1.5, size - 3, size - 3, undefined, 'FAST');
      return;
    } catch {
      // Logo illisible : on retombe sur le monogramme plutôt que d'échouer.
    }
  }
  pdf.setTextColor(...COLOR.primary);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(size * 0.42);
  pdf.text(initials(company?.name), x + size / 2, y + size / 2 + size * 0.15, { align: 'center' });
}

function drawHeader(pdf, { kind, doc, company }) {
  const height = 40;
  pdf.setFillColor(...COLOR.primary);
  pdf.rect(0, 0, PAGE_W, height, 'F');
  pdf.setFillColor(...COLOR.accent);
  pdf.rect(0, height, PAGE_W, 1.5, 'F');

  drawLogo(pdf, company, M, 9, 22);

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(ascii(company?.name || 'Votre entreprise'), M + 27, 18);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  const subtitle = [company?.legalForm, company?.taxId && `NIF ${company.taxId}`]
    .filter(Boolean)
    .join('  •  ');
  if (subtitle) pdf.text(ascii(subtitle), M + 27, 24);
  if (company?.website) pdf.text(ascii(company.website), M + 27, 29.5);

  const title = kind === KIND.QUOTE ? 'DEVIS' : 'FACTURE';
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(24);
  pdf.text(title, PAGE_W - M, 19, { align: 'right' });
  pdf.setFontSize(11);
  pdf.text(ascii(doc.number), PAGE_W - M, 27, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(ascii(STATUS_LABELS[doc.status] || ''), PAGE_W - M, 33, { align: 'right' });

  return height + 12;
}

function drawParty(pdf, title, lines, x, y, width) {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...COLOR.muted);
  pdf.text(title.toUpperCase(), x, y);

  let cursor = y + 5.5;
  lines.filter(Boolean).forEach((line, index) => {
    pdf.setFont('helvetica', index === 0 ? 'bold' : 'normal');
    pdf.setFontSize(index === 0 ? 10.5 : 9);
    pdf.setTextColor(...(index === 0 ? COLOR.ink : COLOR.muted));
    const wrapped = pdf.splitTextToSize(ascii(line), width);
    pdf.text(wrapped, x, cursor);
    cursor += wrapped.length * (index === 0 ? 5 : 4.4);
  });
  return cursor;
}

function drawParties(pdf, { doc, client, company }, y) {
  const colWidth = (PAGE_W - M * 2 - 10) / 2;

  const emitter = drawParty(pdf, 'Émetteur', [
    company?.name,
    company?.address,
    [company?.city, company?.country].filter(Boolean).join(', '),
    company?.phone,
    company?.email,
  ], M, y, colWidth);

  const billed = drawParty(pdf, 'Facturé à', [
    client?.name || 'Client non renseigné',
    client?.contactName && `À l'attention de ${client.contactName}`,
    client?.address,
    [client?.city, client?.country].filter(Boolean).join(', '),
    client?.phone,
    client?.email,
  ], M + colWidth + 10, y, colWidth);

  return Math.max(emitter, billed) + 4;
}

function drawDates(pdf, doc, y) {
  const height = 13;
  pdf.setFillColor(...COLOR.zebra);
  pdf.setDrawColor(...COLOR.line);
  pdf.roundedRect(M, y, PAGE_W - M * 2, height, 2, 2, 'FD');

  const cells = [
    ["Date d'émission", formatDateShort(doc.issueDate)],
    ['Échéance', formatDateShort(doc.dueDate)],
    ['Devise', CURRENCY_LABEL],
  ];
  const cellWidth = (PAGE_W - M * 2) / cells.length;

  cells.forEach(([label, value], index) => {
    const x = M + cellWidth * index + 5;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...COLOR.muted);
    pdf.text(ascii(label), x, y + 5);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...COLOR.ink);
    pdf.text(ascii(value), x, y + 10);
  });

  return y + height + 8;
}

function drawItems(pdf, doc, y) {
  const rows = (doc.items || []).map((item) => [
    ascii(item.designation || '—'),
    String(item.quantity ?? 0),
    money(item.unitPrice),
    money(lineAmount(item)),
  ]);

  autoTable(pdf, {
    startY: y,
    head: [['Désignation', 'Qté', 'Prix unitaire', 'Montant']],
    body: rows.length ? rows : [['Aucune prestation', '', '', '']],
    margin: { left: M, right: M, bottom: 28 },
    styles: {
      font: 'helvetica', fontSize: 9, cellPadding: { top: 3, bottom: 3, left: 3, right: 3 },
      textColor: COLOR.ink, lineColor: COLOR.line, lineWidth: 0.1, overflow: 'linebreak',
    },
    headStyles: {
      fillColor: COLOR.primary, textColor: [255, 255, 255], fontStyle: 'bold',
      fontSize: 8.5, halign: 'left',
    },
    alternateRowStyles: { fillColor: COLOR.zebra },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 18, halign: 'right' },
      2: { cellWidth: 33, halign: 'right' },
      3: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
    },
  });

  return pdf.lastAutoTable.finalY + 6;
}

function drawTotals(pdf, doc, y) {
  const totals = computeTotals(doc);
  const width = 78;
  const x = PAGE_W - M - width;

  const rows = [['Sous-total', money(totals.subtotal)]];
  if (totals.discountRate) rows.push([`Remise (${totals.discountRate} %)`, `-${money(totals.discount)}`]);
  if (totals.taxRate) rows.push([`Taxe (${totals.taxRate} %)`, money(totals.tax)]);

  let cursor = y;
  rows.forEach(([label, value]) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...COLOR.muted);
    pdf.text(ascii(label), x, cursor);
    pdf.setTextColor(...COLOR.ink);
    pdf.text(ascii(value), PAGE_W - M, cursor, { align: 'right' });
    cursor += 5.5;
  });

  cursor += 1;
  pdf.setFillColor(...COLOR.primary);
  pdf.roundedRect(x, cursor, width, 13, 2, 2, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text('TOTAL À PAYER', x + 4, cursor + 8);
  pdf.setFontSize(11.5);
  pdf.text(money(totals.total), PAGE_W - M - 4, cursor + 8, { align: 'right' });

  return cursor + 13 + 8;
}

function drawPaymentBlock(pdf, { company, qrDataURL }, y) {
  const accounts = company?.momoAccounts || [];
  const qrSize = 30;
  const textWidth = PAGE_W - M * 2 - qrSize - 8;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(...COLOR.muted);
  pdf.text('PAIEMENT MOBILE MONEY', M, y);

  let cursor = y + 5.5;
  if (accounts.length) {
    accounts.forEach((account) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(...COLOR.ink);
      const name = `${operatorName(account.operator)}${account.isDefault ? ' (par défaut)' : ''}`;
      pdf.text(ascii(name), M, cursor);
      cursor += 4.4;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(...COLOR.muted);
      const detail = [account.number, account.holder].filter(Boolean).join('  —  ');
      pdf.text(ascii(detail), M, cursor, { maxWidth: textWidth });
      cursor += 5.5;
    });
  } else {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...COLOR.muted);
    pdf.text('Aucun compte Mobile Money enregistré.', M, cursor);
    cursor += 5.5;
  }

  if (qrDataURL) {
    const qrX = PAGE_W - M - qrSize;
    try {
      pdf.addImage(qrDataURL, 'PNG', qrX, y - 4, qrSize, qrSize, undefined, 'FAST');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.5);
      pdf.setTextColor(...COLOR.muted);
      pdf.text('Scannez pour les infos de paiement', qrX + qrSize / 2, y - 4 + qrSize + 3.5, { align: 'center' });
    } catch {
      // QR indisponible : le reste du document doit rester exploitable.
    }
  }

  return Math.max(cursor, y + qrSize + 4) + 4;
}

function drawNotes(pdf, doc, y) {
  const blocks = [
    doc.terms && ['Conditions de règlement', doc.terms],
    doc.notes && ['Notes', doc.notes],
  ].filter(Boolean);
  if (!blocks.length) return y;

  let cursor = y;
  blocks.forEach(([title, body]) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...COLOR.muted);
    pdf.text(title.toUpperCase(), M, cursor);
    cursor += 4.5;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...COLOR.ink);
    const wrapped = pdf.splitTextToSize(ascii(body), PAGE_W - M * 2);
    pdf.text(wrapped, M, cursor);
    cursor += wrapped.length * 4.4 + 4;
  });
  return cursor;
}

function drawFooters(pdf, company) {
  const total = pdf.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(...COLOR.line);
    pdf.setLineWidth(0.2);
    pdf.line(M, PAGE_H - 16, PAGE_W - M, PAGE_H - 16);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...COLOR.muted);
    const left = [company?.name, company?.phone, company?.email].filter(Boolean).join('  •  ');
    pdf.text(ascii(left), M, PAGE_H - 11, { maxWidth: PAGE_W - M * 2 - 30 });
    pdf.text(`Page ${page} / ${total}`, PAGE_W - M, PAGE_H - 11, { align: 'right' });
  }
}

/** Nom de fichier du PDF (PA-1). */
export function pdfFileName(kind, doc) {
  const prefix = kind === KIND.QUOTE ? 'Devis' : 'Facture';
  return `${prefix}_${(doc.number || 'sans-numero').replace(/[^\w-]/g, '_')}.pdf`;
}

/** Construit le document PDF complet. */
export async function buildDocumentPDF({ kind, doc, client, company }) {
  let qrDataURL = null;
  try {
    qrDataURL = await generateQRDataURL(buildQRPayload({ kind, doc, client, company }), { width: 480 });
  } catch {
    // Le PDF reste valide sans QR plutôt que d'échouer entièrement.
  }

  // Relu à chaque génération : les tokens peuvent avoir changé depuis le
  // chargement du module (feuille de styles appliquée après, thème modifié).
  COLOR = pdfPalette();

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pdf.setProperties({
    title: `${kind === KIND.QUOTE ? 'Devis' : 'Facture'} ${doc.number}`,
    subject: client?.name || '',
    author: company?.name || 'Factura Africa',
    creator: 'Factura Africa',
  });

  let y = drawHeader(pdf, { kind, doc, company });
  y = drawParties(pdf, { doc, client, company }, y);
  y = drawDates(pdf, doc, y);
  y = drawItems(pdf, doc, y);

  // Sous le tableau, on garde de quoi loger totaux + paiement sans chevaucher le pied de page.
  if (y > PAGE_H - 95) {
    pdf.addPage();
    y = 25;
  }

  y = drawTotals(pdf, doc, y);
  y = drawPaymentBlock(pdf, { company, qrDataURL }, y);
  drawNotes(pdf, doc, y);
  drawFooters(pdf, company);

  return pdf;
}

/** Génère et télécharge le PDF (PA-1). */
export async function downloadDocumentPDF(context) {
  const pdf = await buildDocumentPDF(context);
  pdf.save(pdfFileName(context.kind, context.doc));
  return pdf;
}

/** Aperçu à l'écran. */
export async function documentPDFDataURL(context) {
  const pdf = await buildDocumentPDF(context);
  return pdf.output('datauristring');
}

/** Le PDF sous forme de fichier, pour le partage natif (PA-3). */
export async function documentPDFFile(context) {
  const pdf = await buildDocumentPDF(context);
  const blob = pdf.output('blob');
  const name = pdfFileName(context.kind, context.doc);
  if (typeof File === 'function') return new File([blob], name, { type: 'application/pdf' });
  blob.name = name;
  return blob;
}
