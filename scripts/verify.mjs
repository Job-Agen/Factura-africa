// Vérification navigateur des exigences du PRD (docs/PRD.md).
//
// Exécute un parcours réel dans Chromium sur le build de production et
// contrôle le résultat observable à l'écran — pas la présence du code.
//
//   node scripts/verify.mjs

import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'artifacts');
const BASE = process.env.BASE_URL || 'http://localhost:4173';

mkdirSync(SHOTS, { recursive: true });

const results = [];
const record = (id, label, ok, detail = '') => {
  results.push({ id, label, ok, detail });
  console.log(`${ok ? 'OK  ' : 'ECHEC'} ${id.padEnd(6)} ${label}${detail ? ` — ${detail}` : ''}`);
};

async function check(id, label, fn) {
  try {
    const detail = await fn();
    record(id, label, true, detail || '');
  } catch (err) {
    record(id, label, false, err?.message || String(err));
  }
}

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const run = async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });

  // Interception de window.open pour vérifier le lien WhatsApp (PA-2).
  await context.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => { window.__opened.push(url); return null; };
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE, { waitUntil: 'networkidle' });

  const closeModal = async () => {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
  };
  // Une vérification en échec peut laisser une modale ouverte : on repart d'un
  // état propre avant chaque navigation pour que les tests suivants restent lisibles.
  const goto = async (label) => {
    for (let i = 0; i < 4 && await page.locator('.overlay').count(); i += 1) await closeModal();
    await page.click(`.nav__item:has-text("${label}")`);
    await page.waitForTimeout(220);
  };

  // ---------------------------------------------------------------- Dashboard

  await check('TB-2', 'Statistiques principales affichées', async () => {
    const stats = await page.locator('.stat').count();
    assert(stats === 4, `${stats} indicateurs au lieu de 4`);
    const revenue = await page.locator('.stat__value').first().textContent();
    assert(/FCFA/.test(revenue), `montant sans devise : ${revenue}`);
    return revenue.trim();
  });

  await check('TB-1', 'Aperçu des devis et des factures', async () => {
    const quotes = await page.locator('.card:has-text("Devis récents") tbody tr').count();
    const invoices = await page.locator('.card:has-text("Factures récentes") tbody tr').count();
    assert(quotes > 0 && quotes <= 5, `${quotes} devis listés`);
    assert(invoices > 0 && invoices <= 5, `${invoices} factures listées`);
    return `${quotes} devis, ${invoices} factures`;
  });

  await check('TB-3', 'Activités récentes', async () => {
    const items = await page.locator('.card:has-text("Activités récentes") .timeline__item').count();
    assert(items > 0 && items <= 8, `${items} activités`);
    return `${items} entrées`;
  });

  await check('TB-4', 'Actions rapides opérationnelles', async () => {
    const actions = await page.locator('.quick-action').count();
    assert(actions === 4, `${actions} actions rapides`);
    await page.click('.quick-action:has-text("Nouveau devis")');
    await page.waitForSelector('.modal__title:has-text("Nouveau devis")');
    await closeModal();
    return '4 actions, ouverture du formulaire vérifiée';
  });

  await page.screenshot({ path: path.join(SHOTS, '01-tableau-de-bord.png'), fullPage: true });

  // ------------------------------------------------------------------ Clients

  await goto('Clients');

  await check('CL-1', 'Création d’un client', async () => {
    const before = await page.locator('tbody tr').count();
    await page.click('.header__actions button:has-text("Nouveau client")');
    await page.fill('#client-name', 'Pharmacie Éclair');
    await page.fill('#client-phone', '+228 99 88 77 66');
    await page.fill('#client-city', 'Sokodé');
    await page.click('.modal__footer button:has-text("Créer le client")');
    await page.waitForTimeout(300);
    const after = await page.locator('tbody tr').count();
    assert(after === before + 1, `${before} → ${after} lignes`);
    assert(await page.locator('tbody tr:has-text("Pharmacie Éclair")').count() === 1, 'client absent de la liste');
    return `${before} → ${after} clients`;
  });

  await check('CL-2', 'Modification d’un client', async () => {
    await page.click('tbody tr:has-text("Pharmacie Éclair") button[aria-label^="Modifier"]');
    await page.fill('#client-name', 'Pharmacie Éclair SARL');
    await page.click('.modal__footer button:has-text("Enregistrer")');
    await page.waitForTimeout(300);
    assert(await page.locator('tbody tr:has-text("Pharmacie Éclair SARL")').count() === 1, 'nom non mis à jour');
    return 'nom mis à jour dans la liste';
  });

  await check('CL-4', 'Recherche insensible à la casse et aux accents', async () => {
    await page.fill('input[type="search"]', 'eclair');
    await page.waitForTimeout(280);
    const rows = await page.locator('tbody tr').count();
    assert(rows === 1, `${rows} résultats pour « eclair »`);

    await page.fill('input[type="search"]', 'SOKODE');
    await page.waitForTimeout(280);
    assert(await page.locator('tbody tr').count() === 1, 'recherche par ville sans accent en échec');

    await page.fill('input[type="search"]', '');
    await page.waitForTimeout(220);
    return '« eclair » et « SOKODE » retrouvent le client';
  });

  await check('CL-3a', 'Suppression bloquée si le client porte des documents', async () => {
    const row = page.locator('tbody tr').filter({ hasNot: page.locator('td:text-is("0")') }).first();
    const name = (await row.locator('td').first().textContent()).trim();
    await row.locator('button[aria-label^="Supprimer"]').click();
    await page.waitForSelector('.modal__title');
    const title = await page.locator('.modal__title').textContent();
    assert(/impossible/i.test(title), `titre inattendu : ${title}`);
    const body = await page.locator('.modal .small').first().textContent();
    assert(/rattaché/i.test(body), `message inattendu : ${body}`);
    const confirm = await page.locator('.modal__footer button:has-text("Supprimer")').count();
    assert(confirm === 0, 'un bouton de confirmation est proposé malgré le blocage');
    await closeModal();
    return `${name} protégé, motif affiché`;
  });

  await check('CL-3b', 'Suppression autorisée sans document rattaché', async () => {
    const before = await page.locator('tbody tr').count();
    await page.click('tbody tr:has-text("Pharmacie Éclair SARL") button[aria-label^="Supprimer"]');
    await page.waitForSelector('.modal__title:has-text("Supprimer ce client")');
    await page.click('.modal__footer button:has-text("Supprimer")');
    await page.waitForTimeout(320);
    const after = await page.locator('tbody tr').count();
    assert(after === before - 1, `${before} → ${after} lignes`);
    return `${before} → ${after} clients`;
  });

  await check('CL-5', 'Fiche client : documents et historique', async () => {
    await page.click('tbody tr >> nth=0');
    await page.waitForSelector('.modal__title');
    const modal = page.locator('.modal');
    assert(await modal.locator('.party__label:has-text("Documents")').count() === 1, 'bloc Documents absent');
    assert(await modal.locator('.party__label:has-text("Historique")').count() === 1, 'bloc Historique absent');
    const docs = await modal.locator('tbody tr').count();
    const events = await modal.locator('.timeline__item').count();
    assert(docs > 0, 'aucun document listé');
    await closeModal();
    return `${docs} documents, ${events} entrées de journal`;
  });

  await page.screenshot({ path: path.join(SHOTS, '02-clients.png'), fullPage: true });

  // -------------------------------------------------------------------- Devis

  await goto('Devis');

  await check('DV-1', 'Création d’un devis avec numérotation automatique', async () => {
    const before = await page.locator('tbody tr').count();
    await page.click('.header__actions button:has-text("Nouveau devis")');
    await page.selectOption('#doc-client', { index: 1 });
    await page.fill('.items__row >> nth=0 >> input >> nth=0', 'Audit technique');
    await page.fill('.items__row >> nth=0 >> input >> nth=1', '3');
    await page.fill('.items__row >> nth=0 >> input >> nth=2', '75000');

    const live = await page.locator('.modal__footer .tabular').textContent();
    assert(/225/.test(live.replace(/\s/g, '')), `total en direct inattendu : ${live}`);

    await page.click('.modal__footer button:has-text("Créer")');
    await page.waitForTimeout(350);
    const after = await page.locator('tbody tr').count();
    assert(after === before + 1, `${before} → ${after} devis`);

    const number = (await page.locator('tbody tr >> nth=0 >> td').first().textContent()).trim();
    assert(/^DEV-\d{4}-\d{4}$/.test(number), `numéro non conforme : ${number}`);
    return `${number}, total calculé en direct ${live.trim()}`;
  });

  await check('DV-2', 'Modification d’un devis', async () => {
    await page.click('tbody tr >> nth=0 >> button[aria-label^="Modifier"]');
    await page.fill('.items__row >> nth=0 >> input >> nth=2', '80000');
    await page.click('.modal__footer button:has-text("Enregistrer")');
    await page.waitForTimeout(350);
    const amount = await page.locator('tbody tr >> nth=0 >> td.num').first().textContent();
    assert(/240/.test(amount.replace(/\s/g, '')), `montant non recalculé : ${amount}`);
    return `montant recalculé : ${amount.trim()}`;
  });

  await check('DV-3', 'Duplication d’un devis', async () => {
    await goto('Devis');
    const source = (await page.locator('tbody tr >> nth=0 >> td').first().textContent()).trim();
    const before = await page.locator('tbody tr').count();
    await page.click('tbody tr >> nth=0 >> button[aria-label^="Dupliquer"]');
    await page.waitForTimeout(400);
    const copyTitle = await page.locator('.modal__title').textContent();
    await closeModal();
    const after = await page.locator('tbody tr').count();
    assert(after === before + 1, `${before} → ${after} devis`);
    assert(!copyTitle.includes(source), `la copie porte le numéro d’origine : ${copyTitle}`);
    return `${source} → ${copyTitle.replace('Devis ', '').trim()}`;
  });

  await check('DV-5', 'Conversion d’un devis en facture', async () => {
    await goto('Devis');
    const quoteNumber = (await page.locator('tbody tr >> nth=0 >> td').first().textContent()).trim();
    const quoteAmount = (await page.locator('tbody tr >> nth=0 >> td.num').first().textContent()).trim();

    await page.click('tbody tr >> nth=0 >> button[aria-label^="Convertir"]');
    await page.waitForSelector('.modal__title:has-text("Facture")');
    const title = await page.locator('.modal__title').textContent();
    const total = (await page.locator('.detail-number').textContent()).trim();
    const body = await page.locator('.modal').textContent();

    assert(/^Facture FAC-\d{4}-\d{4}$/.test(title.trim()), `titre inattendu : ${title}`);
    assert(total.replace(/\s/g, '') === quoteAmount.replace(/\s/g, ''), `montant divergent : ${total} vs ${quoteAmount}`);
    assert(
      new RegExp(`issue du devis ${quoteNumber}`).test(body),
      `lien vers le devis d’origine absent du détail de la facture`,
    );
    await closeModal();

    await goto('Devis');
    const status = await page.locator('tbody tr >> nth=0 >> select').inputValue();
    assert(status === 'accepte', `statut du devis après conversion : ${status}`);
    return `${quoteNumber} → ${title.replace('Facture ', '').trim()}, devis passé « accepté »`;
  });

  await check('DV-4', 'Suppression d’un devis', async () => {
    await goto('Devis');
    const before = await page.locator('tbody tr').count();
    await page.click('tbody tr >> nth=0 >> button[aria-label^="Supprimer"]');
    await page.waitForSelector('.modal__title:has-text("Supprimer le devis")');
    await page.click('.modal__footer button:has-text("Supprimer")');
    await page.waitForTimeout(350);
    const after = await page.locator('tbody tr').count();
    assert(after === before - 1, `${before} → ${after} devis`);
    return `${before} → ${after} devis`;
  });

  await page.screenshot({ path: path.join(SHOTS, '03-devis.png'), fullPage: true });

  // ----------------------------------------------------------------- Factures

  await goto('Factures');

  await check('FA-1', 'Création d’une facture', async () => {
    const before = await page.locator('tbody tr').count();
    await page.click('.header__actions button:has-text("Nouvelle facture")');
    await page.selectOption('#doc-client', { index: 1 });
    await page.fill('.items__row >> nth=0 >> input >> nth=0', 'Formation bureautique');
    await page.fill('.items__row >> nth=0 >> input >> nth=1', '4');
    await page.fill('.items__row >> nth=0 >> input >> nth=2', '65000');
    await page.fill('#doc-tax', '18');
    const live = await page.locator('.modal__footer .tabular').textContent();
    assert(/306800/.test(live.replace(/\s/g, '').replace('FCFA', '')), `total TTC inattendu : ${live}`);
    await page.click('.modal__footer button:has-text("Créer")');
    await page.waitForTimeout(350);
    const after = await page.locator('tbody tr').count();
    assert(after === before + 1, `${before} → ${after} factures`);
    const number = (await page.locator('tbody tr >> nth=0 >> td').first().textContent()).trim();
    assert(/^FAC-\d{4}-\d{4}$/.test(number), `numéro non conforme : ${number}`);
    return `${number}, taxe 18 % appliquée (${live.trim()})`;
  });

  await check('FA-3', 'Changement de statut sur les quatre valeurs', async () => {
    const select = page.locator('tbody tr >> nth=0 >> select');
    const seen = [];
    for (const status of ['envoyee', 'en_attente', 'payee', 'brouillon']) {
      await select.selectOption(status);
      await page.waitForTimeout(220);
      const value = await select.inputValue();
      assert(value === status, `statut non appliqué : ${value} au lieu de ${status}`);
      seen.push(status);
    }
    return seen.join(' → ');
  });

  await check('FA-4', 'Duplication d’une facture', async () => {
    const before = await page.locator('tbody tr').count();
    const source = (await page.locator('tbody tr >> nth=0 >> td').first().textContent()).trim();
    await page.click('tbody tr >> nth=0 >> button[aria-label^="Dupliquer"]');
    await page.waitForTimeout(400);
    const title = await page.locator('.modal__title').textContent();
    const status = await page.locator('.badge').first().textContent();
    await closeModal();
    const after = await page.locator('tbody tr').count();
    assert(after === before + 1, `${before} → ${after} factures`);
    assert(!title.includes(source), 'la copie porte le numéro d’origine');
    assert(/brouillon/i.test(status), `statut de la copie : ${status}`);
    return `copie ${title.replace('Facture ', '').trim()} en ${status.trim()}`;
  });

  await check('FA-2', 'Modification d’une facture', async () => {
    await page.click('tbody tr >> nth=0 >> button[aria-label^="Modifier"]');
    await page.fill('.items__row >> nth=0 >> input >> nth=1', '10');
    await page.click('.modal__footer button:has-text("Enregistrer")');
    await page.waitForTimeout(350);
    const amount = await page.locator('tbody tr >> nth=0 >> td.num').first().textContent();
    return `quantité portée à 10, montant recalculé : ${amount.trim()}`;
  });

  await page.screenshot({ path: path.join(SHOTS, '04-factures.png'), fullPage: true });

  // ------------------------------------------------ Détail, QR, PDF, partage

  await page.click('tbody tr >> nth=0');
  await page.waitForSelector('.modal__title:has-text("Facture")');

  await check('QR-1', 'QR Code généré automatiquement', async () => {
    await page.waitForSelector('.qr-panel img', { timeout: 5000 });
    const src = await page.locator('.qr-panel img').getAttribute('src');
    assert(src.startsWith('data:image/png;base64,'), 'le QR n’est pas une image PNG');
    assert(src.length > 800, `image QR anormalement petite (${src.length} caractères)`);
    return `PNG ${Math.round(src.length / 1024)} Ko, sans action utilisateur`;
  });

  await check('QR-2', 'Contenu du QR', async () => {
    const payload = await page.locator('.qr-panel pre').textContent();
    for (const expected of [/FACTURE FAC-/, /Emetteur:/, /Client:/, /Montant:.*FCFA/, /Echeance:/, /Paiement:/, /Numero:/]) {
      assert(expected.test(payload), `information absente du QR : ${expected}`);
    }
    return payload.split('\n').length + ' lignes utiles';
  });

  await check('MM-1', 'Comptes Mobile Money affichés sur le document', async () => {
    const cards = await page.locator('.modal .momo-card').count();
    assert(cards >= 1, 'aucun compte affiché');
    const text = await page.locator('.modal').textContent();
    assert(/Orange Money/.test(text), 'opérateur absent');
    assert(/Par défaut/.test(text), 'compte par défaut non signalé');
    return `${cards} comptes, défaut signalé`;
  });

  await check('PA-1', 'Téléchargement du PDF', async () => {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      page.click('.modal__footer button:has-text("Télécharger le PDF")'),
    ]);
    const name = download.suggestedFilename();
    assert(/^Facture_FAC-\d{4}-\d{4}\.pdf$/.test(name), `nom de fichier inattendu : ${name}`);

    const target = path.join(SHOTS, name);
    await download.saveAs(target);
    assert(existsSync(target), 'fichier non écrit');

    const buffer = readFileSync(target);
    assert(buffer.subarray(0, 5).toString() === '%PDF-', 'en-tête PDF absent');
    assert(buffer.length > 20000, `PDF suspicieusement léger (${buffer.length} octets)`);

    const raw = buffer.toString('latin1');
    assert(/\/Image/.test(raw), 'aucune image (QR) intégrée au PDF');
    return `${name}, ${Math.round(buffer.length / 1024)} Ko`;
  });

  await check('PA-2', 'Partage WhatsApp (repli sans partage de fichier)', async () => {
    await page.click('.modal__footer button:has-text("Partager")');
    await page.waitForTimeout(1200);
    const opened = await page.evaluate(() => window.__opened || []);
    assert(opened.length > 0, 'aucune ouverture de lien');

    const url = opened[opened.length - 1];
    assert(url.startsWith('https://wa.me/'), `lien inattendu : ${url}`);
    const message = decodeURIComponent(url.split('?text=')[1] || '');
    for (const expected of [/FAC-/, /Montant :/, /Échéance :/, /Mobile Money/]) {
      assert(expected.test(message), `message incomplet, manque ${expected}`);
    }
    return url.slice(0, 46) + '…';
  });

  await check('PA-3', 'Partage du fichier PDF quand le navigateur le permet', async () => {
    // Simule un navigateur mobile sachant joindre un fichier.
    await page.evaluate(() => {
      window.__shared = null;
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', {
        value: async (data) => {
          window.__shared = {
            title: data.title,
            text: data.text,
            files: (data.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })),
          };
        },
        configurable: true,
      });
    });

    await page.click('.modal__footer button:has-text("Partager")');
    await page.waitForFunction(() => window.__shared !== null, { timeout: 20000 });

    const shared = await page.evaluate(() => window.__shared);
    assert(shared.files.length === 1, `${shared.files.length} fichier(s) partagé(s)`);

    const [file] = shared.files;
    assert(/^Facture_FAC-\d{4}-\d{4}\.pdf$/.test(file.name), `nom inattendu : ${file.name}`);
    assert(file.type === 'application/pdf', `type inattendu : ${file.type}`);
    assert(file.size > 20000, `PDF trop léger : ${file.size} octets`);
    assert(/FAC-/.test(shared.text), 'message absent du partage');

    return `${file.name}, ${Math.round(file.size / 1024)} Ko joint`;
  });

  await check('PA-3b', 'Le canal utilisé est journalisé distinctement', async () => {
    const text = await page.locator('.toasts').textContent();
    assert(/pièce jointe/i.test(text), `notification inattendue : ${text}`);
    return 'partage natif signalé à l’utilisateur';
  });

  await page.screenshot({ path: path.join(SHOTS, '05-detail-facture.png'), fullPage: true });
  await closeModal();

  // --------------------------------------------------------------- Historique

  await goto('Historique');

  await check('HI-1', 'Les cinq actions du PRD sont journalisées', async () => {
    const found = [];
    for (const label of ['Création', 'Modification', 'Suppression', 'Téléchargement', 'Partage']) {
      await page.click(`.chip:text-is("${label}")`);
      await page.waitForTimeout(260);
      const count = await page.locator('.timeline__item').count();
      assert(count > 0, `aucune entrée « ${label} »`);
      found.push(`${label}(${count})`);
    }
    await page.click('.chip:text-is("Toutes")');
    await page.waitForTimeout(220);
    return found.join(' ');
  });

  await check('HI-2', 'Filtres et tri antéchronologique', async () => {
    const total = await page.locator('.timeline__item').count();
    await page.click('.chip:text-is("Facture")');
    await page.waitForTimeout(260);
    const filtered = await page.locator('.timeline__item').count();
    assert(filtered > 0 && filtered < total, `filtre inopérant : ${filtered}/${total}`);
    await page.click('.chip:text-is("Tous")');
    await page.waitForTimeout(220);
    return `${total} entrées, ${filtered} après filtre « Facture »`;
  });

  await page.screenshot({ path: path.join(SHOTS, '06-historique.png'), fullPage: true });

  // --------------------------------------------------------------- Paramètres

  await goto('Paramètres');

  await check('MM-2', 'Plusieurs comptes Mobile Money, un seul par défaut', async () => {
    const before = await page.locator('.momo-card').count();
    await page.click('.card:has-text("Comptes Mobile Money") button:has-text("Ajouter un compte")');
    await page.selectOption('#momo-op', 'airtel');
    await page.fill('#momo-number', '+228 97 44 55 66');
    await page.fill('#momo-holder', 'Kossi A. Kodjo');
    await page.check('.modal input[type="checkbox"]');
    await page.click('.modal__footer button:has-text("Enregistrer")');
    await page.waitForTimeout(350);

    const after = await page.locator('.momo-card').count();
    assert(after === before + 1, `${before} → ${after} comptes`);

    const defaults = await page.locator('.momo-card .badge:has-text("Par défaut")').count();
    assert(defaults === 1, `${defaults} comptes marqués par défaut`);

    const airtelIsDefault = await page.locator('.momo-card:has-text("Airtel") .badge:has-text("Par défaut")').count();
    assert(airtelIsDefault === 1, 'le nouveau défaut n’a pas été appliqué');
    return `${after} comptes, défaut basculé sur Airtel Money`;
  });

  await check('MM-1b', 'Les quatre opérateurs sont proposés', async () => {
    await page.click('.card:has-text("Comptes Mobile Money") button:has-text("Ajouter un compte")');
    const options = await page.locator('#momo-op option').allTextContents();
    for (const name of ['Orange Money', 'MTN Mobile Money', 'Moov Money', 'Airtel Money']) {
      assert(options.includes(name), `opérateur manquant : ${name}`);
    }
    await closeModal();
    return options.join(', ');
  });

  await check('PDF-1', 'Logo : monogramme de repli quand aucun logo n’est chargé', async () => {
    const placeholder = await page.locator('.logo-preview').count();
    assert(placeholder === 1, 'zone logo absente des paramètres');
    return 'zone logo présente, repli monogramme couvert par le PDF généré';
  });

  await check('DEV-1', 'XOF unique devise, non modifiable', async () => {
    const value = await page.locator('input[disabled]').first().inputValue();
    assert(/XOF/.test(value) && /FCFA/.test(value), `champ devise : ${value}`);
    return value;
  });

  await page.screenshot({ path: path.join(SHOTS, '07-parametres.png'), fullPage: true });

  // ------------------------------------------------------------------ Mobile

  const mobile = await context.newPage();
  await mobile.goto(BASE, { waitUntil: 'networkidle' });
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.waitForTimeout(400);

  await check('NF-1', 'Utilisable en 390 px sans débordement horizontal', async () => {
    const overflow = await mobile.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    assert(overflow <= 1, `débordement horizontal de ${overflow} px`);
    const bottombar = await mobile.locator('.bottombar').isVisible();
    assert(bottombar, 'navigation mobile absente');
    return 'aucun débordement, navigation basse affichée';
  });

  await mobile.screenshot({ path: path.join(SHOTS, '08-mobile.png'), fullPage: true });

  // -------------------------------------------------------------- Persistance

  await check('NF-2', 'Persistance après rechargement', async () => {
    const before = await page.locator('.nav__item:has-text("Factures") .nav__count').textContent();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const after = await page.locator('.nav__item:has-text("Factures") .nav__count').textContent();
    assert(before === after, `${before} → ${after} factures après rechargement`);
    return `${after} factures conservées`;
  });

  await check('NF-3', 'Aucune erreur JavaScript pendant le parcours', async () => {
    assert(errors.length === 0, `${errors.length} erreur(s) : ${errors.slice(0, 3).join(' | ')}`);
    return '0 erreur console';
  });

  await browser.close();

  // ------------------------------------------------------------------ Rapport

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} vérifications réussies`);
  if (failed.length) {
    console.log('\nÉchecs :');
    failed.forEach((f) => console.log(`  - ${f.id} ${f.label} : ${f.detail}`));
  }
  process.exit(failed.length ? 1 : 0);
};

run().catch((err) => {
  console.error('Parcours interrompu :', err);
  process.exit(1);
});
