# Factura Africa

Devis et factures professionnels en XOF pour les TPE d'Afrique de l'Ouest :
export PDF avec QR Code et coordonnées Mobile Money, partage WhatsApp,
journal des actions. Fonctionne hors ligne, sans serveur.

## Démarrage

```bash
npm install
npm run dev        # développement, http://localhost:5173
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production dans `dist/` |
| `npm run preview` | Sert le build de production (port 4173) |
| `npm test` | 24 tests du noyau métier |
| `node scripts/verify.mjs` | 33 vérifications navigateur des exigences du PRD |
| `node scripts/inspect-pdf.mjs <fichier.pdf>` | Contrôle du contenu réel d'un PDF généré |

`verify.mjs` a besoin du build servi par `npm run preview` :

```bash
npm run build && npm run preview &
BASE_URL=http://127.0.0.1:4173 node scripts/verify.mjs
```

Les captures et le PDF produits pendant la vérification sont écrits dans `artifacts/`.

## Fonctionnalités

- **Tableau de bord** — statistiques calculées en direct, aperçu des devis et factures, activités récentes, actions rapides.
- **Clients** — création, modification, suppression protégée, recherche insensible aux accents, historique par client.
- **Devis** — création, modification, duplication, suppression, conversion en facture avec lien réciproque.
- **Factures** — création, modification, duplication, 4 statuts (brouillon, envoyée, payée, en attente).
- **PDF** — logo ou monogramme, informations émetteur et client, tableau des prestations, totaux, QR Code, comptes Mobile Money, pied de page numéroté.
- **QR Code** — généré automatiquement, contenant numéro, montant, échéance et coordonnées de paiement.
- **Mobile Money** — Orange Money, MTN Mobile Money, Moov Money, Airtel Money ; plusieurs comptes, un seul par défaut.
- **Partage** — téléchargement du PDF et message WhatsApp pré-rempli.
- **Historique** — journal filtrable de toutes les actions.

## Documentation

- [`docs/PRD.md`](docs/PRD.md) — spécification du MVP, exigences numérotées et critères d'acceptation.
- [`docs/CONFORMITE.md`](docs/CONFORMITE.md) — rapport de vérification, exigence par exigence, avec les résultats observés.

## Stack

React 19, Vite 8, `jspdf` + `jspdf-autotable`, `qrcode`. Persistance `localStorage`,
isolée dans `src/lib/storage.js` pour permettre un passage ultérieur à un backend
sans toucher au reste du code.

## Données

Les données sont enregistrées dans le navigateur de l'utilisateur. Au premier
lancement, un jeu de démonstration est chargé pour que l'application soit
immédiatement évaluable ; il se réinitialise depuis **Paramètres → Données**.
