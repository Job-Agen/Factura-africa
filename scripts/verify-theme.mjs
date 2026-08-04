// Preuve que les documents générés suivent les tokens CSS.
//
// Surcharge --color-primary-600 dans la page, génère un PDF par l'interface,
// puis contrôle que la nouvelle couleur figure bien dans le flux du document.
// C'est ce qui garantit qu'importer un design system repeindra aussi les PDF.
//
//   node scripts/verify-theme.mjs

import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'artifacts');
const BASE = process.env.BASE_URL || 'http://localhost:4173';

// Violet franc, choisi pour ne ressembler à aucune couleur de la charte actuelle.
const OVERRIDE = '#7c3aed';
const EXPECTED = [124, 58, 237];

mkdirSync(OUT, { recursive: true });

/** Couleurs de remplissage (opérateur `rg`) présentes dans les flux du PDF. */
function fillColors(file) {
  const buffer = readFileSync(file);
  const raw = buffer.toString('latin1');
  const streams = [];
  const re = /stream\r?\n/g;
  let match;
  while ((match = re.exec(raw)) !== null) {
    const start = match.index + match[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) continue;
    try {
      streams.push(zlib.inflateSync(buffer.subarray(start, end)).toString('latin1'));
    } catch { /* flux non compressé ou binaire : ignoré */ }
  }
  const colors = [];
  const colorRe = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/g;
  const content = streams.join('\n');
  while ((match = colorRe.exec(content)) !== null) {
    colors.push([1, 2, 3].map((i) => Math.round(parseFloat(match[i]) * 255)));
  }
  return colors;
}

const near = (a, b) => a.every((n, i) => Math.abs(n - b[i]) <= 2);

const run = async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  const page = await context.newPage();

  await page.goto(BASE, { waitUntil: 'networkidle' });

  // Simule l'arrivée d'un design system : on ne touche qu'au token.
  await page.evaluate((color) => {
    document.documentElement.style.setProperty('--color-primary-600', color);
  }, OVERRIDE);

  await page.click('.nav__item:has-text("Factures")');
  await page.waitForTimeout(300);
  await page.click('tbody tr >> nth=0');
  await page.waitForSelector('.modal__footer button:has-text("Télécharger le PDF")');

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click('.modal__footer button:has-text("Télécharger le PDF")'),
  ]);

  const file = path.join(OUT, 'theme-override.pdf');
  await download.saveAs(file);
  await browser.close();

  const colors = fillColors(file);
  const found = colors.some((c) => near(c, EXPECTED));

  console.log(`Token surchargé : --color-primary-600 = ${OVERRIDE} (RGB ${EXPECTED.join(', ')})`);
  console.log(`Couleurs de remplissage relevées dans le PDF : ${colors.length}`);
  console.log(`${found ? 'OK   ' : 'ECHEC'} la couleur du token est présente dans le PDF généré`);

  if (!found) {
    console.log('Échantillon :', colors.slice(0, 8).map((c) => c.join(',')).join(' | '));
    process.exit(1);
  }
  process.exit(0);
};

run().catch((err) => {
  console.error('Vérification interrompue :', err);
  process.exit(1);
});
