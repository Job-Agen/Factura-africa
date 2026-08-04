// Extraction du texte d'un PDF généré, pour vérifier son contenu réel
// (PDF-2, PDF-3, PDF-4, PDF-7) sans dépendance externe.
//
//   node scripts/inspect-pdf.mjs artifacts/Facture_FAC-2026-0007.pdf

import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';

const file = process.argv[2];
if (!file) {
  console.error('Usage : node scripts/inspect-pdf.mjs <fichier.pdf>');
  process.exit(1);
}

const buffer = readFileSync(file);
const raw = buffer.toString('latin1');

// Décompresse chaque flux FlateDecode du document.
const chunks = [];
const re = /stream\r?\n/g;
let match;
while ((match = re.exec(raw)) !== null) {
  const start = match.index + match[0].length;
  const end = raw.indexOf('endstream', start);
  if (end < 0) continue;
  const slice = buffer.subarray(start, end);
  try {
    chunks.push(zlib.inflateSync(slice).toString('latin1'));
  } catch {
    chunks.push(slice.toString('latin1'));
  }
}

const content = chunks.join('\n');

// Récupère les chaînes passées aux opérateurs de dessin de texte.
const text = [];
const textRe = /\(((?:\\.|[^\\()])*)\)\s*Tj/g;
while ((match = textRe.exec(content)) !== null) {
  text.push(
    match[1]
      .replace(/\\(\d{3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
      .replace(/\\([()\\])/g, '$1'),
  );
}

const flat = text.join('\n');
const images = (raw.match(/\/Subtype\s*\/Image/g) || []).length;
const pages = (raw.match(/\/Type\s*\/Page[^s]/g) || []).length;

console.log(`Fichier : ${file}`);
console.log(`Taille  : ${Math.round(buffer.length / 1024)} Ko`);
console.log(`Pages   : ${pages}`);
console.log(`Images  : ${images}`);
console.log('--- Texte extrait ---');
console.log(flat);

// Contrôles d'acceptation
const checks = [
  ['PDF-2', 'Raison sociale', /Kodjo Digital Services/],
  ['PDF-2', 'Adresse entreprise', /Cocotiers|Tokoin/],
  ['PDF-2', 'Identifiant fiscal', /TG-2024-A-1187/],
  ['PDF-2', 'Contact entreprise', /contact@kodjo-digital\.tg/],
  ['PDF-3', 'Libellé « Facturé à »', /factur[ée]\s*à/i],
  ['PDF-3', 'Identité du client', /Boulangerie La Palme/],
  ['PDF-3', 'Contact et adresse du client', /Afi Mensah[\s\S]*Libération/],
  ['PDF-4', 'En-têtes du tableau', /Désignation|Dsignation|Prix unitaire/],
  ['PDF-4', 'Ligne de prestation', /Formation bureautique/],
  ['PDF-5', 'Sous-total', /Sous-total/],
  ['PDF-5', 'Total à payer', /TOTAL/],
  ['PDF-7', 'Bloc Mobile Money', /MOBILE MONEY/],
  ['PDF-7', 'Opérateur', /Orange Money|Airtel Money/],
  ['PDF-8', 'Pied de page numéroté', /Page 1 \/ \d/],
];

console.log('--- Contrôles ---');
let failed = 0;
for (const [id, label, pattern] of checks) {
  const ok = pattern.test(flat);
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK  ' : 'ECHEC'} ${id.padEnd(6)} ${label}`);
}

const qrOk = images >= 1;
console.log(`${qrOk ? 'OK  ' : 'ECHEC'} PDF-6  QR Code intégré (${images} image(s))`);
if (!qrOk) failed += 1;

console.log(`\n${checks.length + 1 - failed}/${checks.length + 1} contrôles réussis`);
process.exit(failed ? 1 : 0);
