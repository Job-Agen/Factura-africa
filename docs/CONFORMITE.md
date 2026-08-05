# Rapport de conformité — MVP Factura Africa

Vérification des exigences de `docs/PRD.md`. Chaque ligne porte le **résultat
observé**, pas une intention.

**Date** : 4 août 2026 · **Commit** : branche `claude/factura-africa-design-system-84iv2y`

## Méthode

Trois niveaux de preuve, tous rejouables :

| Commande | Portée | Résultat |
|---|---|---|
| `npm test` | 26 tests du noyau métier (`node --test`) | **26/26** |
| `npm run build && node scripts/verify.mjs` | 35 vérifications dans Chromium sur le build de production | **35/35** |
| `node scripts/inspect-pdf.mjs artifacts/<fichier>.pdf` | 15 contrôles du contenu réel d'un PDF généré | **15/15** |
| `node scripts/verify-theme.mjs` | Propagation des tokens CSS jusqu'aux PDF | **OK** |

Le parcours navigateur clique dans l'application, lit ce qui s'affiche, télécharge
réellement le PDF et intercepte le lien WhatsApp. Les captures sont dans `artifacts/`.

---

## 1. Tableau de bord

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| TB-1 | Aperçu des devis et factures | ✅ | 3 devis et 4 factures listés, numéro + client + montant + statut, clic ouvrant le document |
| TB-2 | Statistiques principales | ✅ | 4 indicateurs ; CA encaissé `820 000 FCFA`, en attente `425 000 FCFA` ; test `TB-2` confirme l'égalité avec la somme recalculée des factures |
| TB-3 | Activités récentes | ✅ | 8 entrées horodatées, libellées en clair |
| TB-4 | Actions rapides | ✅ | 4 boutons ; « Nouveau devis » ouvre bien le formulaire |

## 2. Gestion des clients

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| CL-1 | Création | ✅ | 4 → 5 clients, entrée `creation` journalisée |
| CL-2 | Modification | ✅ | Renommage répercuté dans la liste, pas de doublon créé |
| CL-3 | Suppression | ✅ | Client avec documents : refusée, motif affiché, **aucun bouton de confirmation proposé**. Client sans document : 5 → 4, entrée `suppression` |
| CL-4 | Recherche | ✅ | « eclair » trouve « Pharmacie Éclair » ; « SOKODE » trouve « Sokodé » |
| CL-5 | Historique | ✅ | Fiche client : 2 documents et 1 entrée de journal affichés |

## 3. Gestion des devis

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| DV-1 | Création | ✅ | `DEV-2026-0004` attribué automatiquement ; total `225 000 FCFA` calculé pendant la saisie |
| DV-2 | Modification | ✅ | Prix unitaire 75 000 → 80 000, montant recalculé à `240 000 FCFA` |
| DV-3 | Duplication | ✅ | `DEV-2026-0004` → `DEV-2026-0005`, statut brouillon, original inchangé, lignes clonées (identifiants distincts) |
| DV-4 | Suppression | ✅ | 5 → 4 devis après confirmation ; le lien de la facture issue du devis est dénoué (pas de référence morte) |
| DV-5 | Conversion en facture | ✅ | `DEV-2026-0005` → `FAC-2026-0005`, montants identiques, lien réciproque posé, devis passé « Accepté ». Une seconde conversion renvoie la facture existante sans en créer une nouvelle |

## 4. Gestion des factures

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| FA-1 | Création | ✅ | `FAC-2026-0006` ; taxe 18 % appliquée, total `306 800 FCFA` |
| FA-2 | Modification | ✅ | Quantité 4 → 10, montant recalculé à `767 000 FCFA` |
| FA-3 | Changement de statut | ✅ | Les 4 statuts appliqués depuis la liste : `envoyée → en attente → payée → brouillon` ; chaque changement journalisé avec l'ancienne et la nouvelle valeur (`Envoyée → Payée`) |
| FA-4 | Duplication | ✅ | `FAC-2026-0007` créée en Brouillon, original intact |

## 5. Génération PDF

Contrôles effectués sur `artifacts/Facture_FAC-2026-0007.pdf` (27 Ko, 1 page),
par extraction du texte réel des flux du document.

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| PDF-1 | Logo de l'entreprise | ✅ | Image dessinée si un logo est chargé ; sans logo, monogramme `KD` tracé — le PDF de test a été produit sans logo, sans zone vide ni erreur |
| PDF-2 | Informations entreprise | ✅ | `Kodjo Digital Services`, `42 rue des Cocotiers, Tokoin`, `Lomé, Togo`, téléphone, e-mail, `NIF TG-2024-A-1187` |
| PDF-3 | Informations client | ✅ | Bloc `FACTURÉ À` : `Boulangerie La Palme`, `À l'attention de Afi Mensah`, adresse, ville, téléphone, e-mail |
| PDF-4 | Tableau des prestations | ✅ | En-têtes `Désignation / Qté / Prix unitaire / Montant` ; ligne `Formation bureautique · 10 · 65 000 FCFA · 650 000 FCFA` |
| PDF-5 | Calcul automatique | ✅ | `Sous-total 650 000` → `Taxe (18 %) 117 000` → `TOTAL À PAYER 767 000 FCFA`, valeurs identiques à celles de l'écran |
| PDF-6 | QR Code | ✅ | 1 objet image intégré au document |
| PDF-7 | Informations Mobile Money | ✅ | `Orange Money (par défaut)` et `Moov Money` avec numéro et titulaire |
| PDF-8 | Design professionnel | ✅ | En-tête coloré, tableau zébré, encadré de total, pied de page `Page 1 / 1` avec les coordonnées de l'émetteur |

## 6. QR Code

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| QR-1 | Génération automatique | ✅ | PNG de 17 Ko produit à l'ouverture du document, sans action de l'utilisateur |
| QR-2 | Contenu utile | ✅ | 10 lignes : type et numéro, émetteur, client, `Montant: 767 000 FCFA (XOF)`, émission, échéance, opérateur, numéro, titulaire, contact |

## 7. Mobile Money

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| MM-1 | Opérateurs supportés | ✅ | Orange Money, MTN Mobile Money, Moov Money, Airtel Money proposés au choix, chacun avec sa couleur |
| MM-2 | Comptes multiples | ✅ | 2 → 3 comptes ; en cochant « par défaut » sur le nouveau compte Airtel, le précédent perd la marque — **exactement un** compte par défaut à tout instant. La suppression du compte par défaut en réattribue un autre |

## 8. Devises

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| DEV-1 | XOF | ✅ | Champ devise verrouillé sur `XOF — FCFA` ; format `1 234 567 FCFA` sans décimale, identique à l'écran et dans le PDF |

## 9. Partage

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| PA-1 | Téléchargement du PDF | ✅ | Fichier `Facture_FAC-2026-0007.pdf` réellement téléchargé (27 Ko, en-tête `%PDF-` valide) ; entrée `telechargement` journalisée |
| PA-2 | Partage WhatsApp | ✅ | `https://wa.me/22891223344?text=…` — numéro du client pré-rempli ; le message contient le numéro de facture, le montant, l'échéance et les coordonnées Mobile Money ; entrée `partage` journalisée |
| PA-3 | Partage du fichier PDF | ✅ | Avec un navigateur sachant joindre un fichier : `navigator.share` reçoit `Facture_FAC-2026-0007.pdf` (27 Ko, `application/pdf`) accompagné du message. Sans ce support : repli automatique sur `wa.me` (vérifié par PA-2, exécuté dans la même session). Le canal retenu est journalisé et signalé à l'utilisateur |

## 10. Historique

| ID | Exigence | Statut | Résultat observé |
|---|---|---|---|
| HI-1 | Actions journalisées | ✅ | Création (12), Modification (4), Suppression (2), Téléchargement (2), Partage (2) — plus duplication, conversion et changement de statut |
| HI-2 | Consultation | ✅ | 31 entrées, tri antéchronologique vérifié ; filtre « Facture » : 15 entrées |
| HI-3 | Fiabilité | ✅ | Test `HI-3` : chaque mutation produit exactement une entrée, la conversion en produit deux (devis + facture) — écriture dans la même opération que la donnée |

## Exigences non fonctionnelles

| Exigence | Statut | Résultat observé |
|---|---|---|
| Mobile ≥ 360 px | ✅ | À 390 px : débordement horizontal de 0 px, navigation basse affichée |
| Hors ligne | ✅ | Aucune requête réseau après chargement : PDF, QR et partage sont produits dans le navigateur |
| Persistance | ✅ | 7 factures conservées après rechargement complet de la page |
| Intégrité des numéros | ✅ | Test dédié : après suppression, le numéro libéré n'est jamais réattribué |
| Stabilité | ✅ | 0 erreur JavaScript sur l'ensemble du parcours |
| Langue | ✅ | Interface, documents et journal intégralement en français |

---

## Bilan

**Les 30 exigences fonctionnelles du PRD sont implémentées et vérifiées.**
Aucune n'est partielle, aucune n'est simulée.

### Anomalies trouvées et corrigées pendant la vérification

1. **Colonne « Statut » tronquée** dans les aperçus du tableau de bord — les tableaux imposaient une largeur minimale de 640 px dans une carte plus étroite. Corrigé par une variante `.table--compact`.
2. **Requête 404 sur le favicon** — visible en console. Corrigé par l'ajout de `public/favicon.svg`.

### Limites assumées du MVP

Ces points ne sont pas des défauts : ils sont hors périmètre (PRD §1) et à traiter à l'étape suivante.

- **Données locales au navigateur.** Pas de compte utilisateur ni de synchronisation : vider les données du navigateur efface tout. L'accès aux données est isolé dans `src/lib/storage.js` pour qu'un passage à un backend ne touche que ce fichier.
- **Le QR Code ne déclenche aucun paiement.** Il transmet des coordonnées lisibles ; l'encaissement reste manuel via l'application Mobile Money. Un QR interopérable exige l'intégration des API opérateurs.
- **Le partage WhatsApp envoie un message, pas le fichier.** `wa.me` ne permet pas de joindre un PDF ; le client reçoit le texte, le PDF se télécharge séparément.
- **XOF uniquement**, comme spécifié.
- **Taxe à taux unique et libre**, saisie par document : ce n'est pas un moteur de TVA réglementaire.
