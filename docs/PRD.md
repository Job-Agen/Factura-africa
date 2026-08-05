# PRD — Factura Africa (MVP)

**Version** 1.0 · **Statut** Approuvé pour développement · **Périmètre** MVP

Ce document est la référence unique du MVP. Chaque exigence porte un identifiant
(`TB-1`, `CL-3`, …) utilisé tel quel dans le rapport de conformité
(`docs/CONFORMITE.md`) et dans les tests. Une fonctionnalité n'est « faite » que
si son critère d'acceptation est vérifiable et vérifié.

---

## 1. Produit

**Factura Africa** permet à un artisan, prestataire ou TPE d'Afrique de l'Ouest
d'émettre des devis et des factures professionnels en XOF, de les exporter en
PDF avec QR Code et coordonnées Mobile Money, et de les transmettre au client
par WhatsApp.

**Utilisateur cible** : entrepreneur individuel ou TPE, souvent sur mobile,
connexion intermittente, encaissement majoritairement par Mobile Money.

**Problème résolu** : les devis et factures sont aujourd'hui rédigés à la main
ou dans un tableur, sans numérotation fiable, sans trace des envois, et sans
moyen simple d'indiquer au client comment payer.

### Hors périmètre du MVP

Explicitement exclus, pour éviter toute ambiguïté à la vérification :
comptabilité et déclarations fiscales, TVA multi-taux réglementaire,
multi-utilisateurs et rôles, multi-devises (hors XOF), relances automatiques,
paiement en ligne réellement encaissé (le QR/Mobile Money **affiche** les
coordonnées, il ne débite rien), synchronisation serveur et application native.

---

## 2. Décisions techniques

| Sujet | Décision | Raison |
|---|---|---|
| Front | React 19 + Vite | Correspond aux `.jsx` du projet design ; build rapide, zéro configuration serveur |
| Langage | JavaScript (JSX) | Pas de couche TypeScript à maintenir sur un MVP |
| Persistance | `localStorage`, dépôt unique versionné | Aucune infra à provisionner, fonctionne hors ligne, adapté à une connexion intermittente |
| PDF | `jspdf` + `jspdf-autotable` | Génération 100 % client, aucun service externe, pas de fuite de données client |
| QR Code | `qrcode` (data-URL PNG) | Intégrable directement dans le PDF et à l'écran |
| Styles | CSS avec tokens (`:root`) | Reprend la logique de tokens du design system (couleurs, espacements, rayons, ombres) |
| Routage | État interne + `hash` | Une seule page, navigation instantanée, pas de dépendance routeur |

**Note sur la persistance.** `localStorage` est un choix de MVP assumé : les
données vivent dans le navigateur de l'utilisateur. Le module d'accès aux
données est isolé dans `src/lib/storage.js` derrière une API unique
(`load`/`save`/`update`), afin qu'un basculement ultérieur vers un backend
(Supabase par exemple) ne touche que ce fichier.

---

## 3. Modèle de données

Un seul objet racine, versionné, sérialisé sous la clé `factura-africa:v1`.

```
DB {
  version: 1
  company:  Company          // l'entreprise de l'utilisateur
  clients:  Client[]
  quotes:   Quote[]          // devis
  invoices: Invoice[]        // factures
  history:  HistoryEntry[]   // journal, le plus récent en tête
  counters: { quote: number, invoice: number }
}

Company {
  name, legalForm, taxId, address, city, country,
  phone, email, website,
  logo: string|null          // data-URL, saisi par l'utilisateur
  momoAccounts: MomoAccount[]
}

MomoAccount {
  id, operator: 'orange'|'mtn'|'moov'|'airtel',
  label, number, holder, isDefault: boolean
}

Client {
  id, name, contactName, phone, email,
  address, city, country, taxId, notes,
  createdAt, updatedAt
}

LineItem { id, designation, quantity, unitPrice }   // montant = quantity × unitPrice

Document (base commune Quote/Invoice) {
  id, number,                // ex. DEV-2026-0001 / FAC-2026-0001
  clientId, issueDate, dueDate,
  items: LineItem[],
  discountRate, taxRate,     // en %, 0 par défaut
  notes, terms,
  createdAt, updatedAt
}

Quote   extends Document { status: 'brouillon'|'envoye'|'accepte'|'refuse',
                           convertedInvoiceId: string|null }
Invoice extends Document { status: 'brouillon'|'envoyee'|'payee'|'en_attente',
                           sourceQuoteId: string|null }

HistoryEntry {
  id, at,                                    // ISO 8601
  action: 'creation'|'modification'|'suppression'|'telechargement'|'partage'|'duplication'|'conversion'|'changement_statut',
  entity: 'client'|'devis'|'facture'|'entreprise',
  entityId, label, detail
}
```

**Règles de calcul** (une seule implémentation, `src/lib/money.js`) :

```
montantLigne = quantity × unitPrice
sousTotal    = Σ montantLigne
remise       = sousTotal × discountRate / 100
baseImposable= sousTotal − remise
taxe         = baseImposable × taxRate / 100
total        = baseImposable + taxe
```

XOF est une devise **sans décimale** : tout montant est arrondi à l'entier le
plus proche à l'affichage comme dans le PDF, et formaté `1 234 567 FCFA`
(espace insécable fine comme séparateur de milliers).

---

## 4. Exigences fonctionnelles

### 4.1 Tableau de bord — `TB`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| TB-1 | Aperçu des devis et factures | Deux blocs listent les 5 devis et 5 factures les plus récents, avec numéro, client, montant, statut ; un clic ouvre le document |
| TB-2 | Statistiques principales | 4 indicateurs : chiffre d'affaires encaissé (factures `payee`), en attente d'encaissement (`envoyee` + `en_attente`), nombre de devis en cours, nombre de clients — tous calculés depuis les données réelles |
| TB-3 | Activités récentes | Les 8 dernières entrées du journal, horodatées et libellées en clair |
| TB-4 | Actions rapides | Boutons « Nouveau devis », « Nouvelle facture », « Nouveau client » ouvrant directement le formulaire correspondant |

### 4.2 Gestion des clients — `CL`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| CL-1 | Création | Formulaire modal ; `nom` obligatoire ; le client apparaît dans la liste et une entrée `creation` est journalisée |
| CL-2 | Modification | Le même formulaire pré-rempli enregistre les changements ; `updatedAt` est actualisé ; entrée `modification` journalisée |
| CL-3 | Suppression | Confirmation explicite ; **refusée** si le client porte au moins un devis ou une facture, avec message expliquant pourquoi ; sinon suppression + entrée `suppression` |
| CL-4 | Recherche | Champ unique filtrant sur nom, contact, téléphone, e-mail et ville, insensible à la casse et aux accents |
| CL-5 | Historique | La fiche client liste ses devis et factures avec montants et statuts, plus les entrées du journal le concernant |

### 4.3 Gestion des devis — `DV`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| DV-1 | Création | Numéro auto `DEV-AAAA-NNNN` non réutilisé ; client, dates, lignes de prestation ; totaux recalculés en direct |
| DV-2 | Modification | Toute donnée reste éditable, lignes comprises ; totaux recalculés ; entrée `modification` |
| DV-3 | Duplication | Crée un nouveau devis, **nouveau numéro**, statut `brouillon`, date d'émission du jour, lignes copiées ; l'original est inchangé |
| DV-4 | Suppression | Confirmation explicite puis suppression + entrée `suppression` |
| DV-5 | Conversion en facture | Génère une facture au statut `brouillon` reprenant client, lignes, remise et taxe ; lie les deux documents (`sourceQuoteId` / `convertedInvoiceId`) ; le devis passe `accepte` ; une conversion déjà faite n'est pas rejouée mais renvoie vers la facture existante |

### 4.4 Gestion des factures — `FA`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| FA-1 | Création | Numéro auto `FAC-AAAA-NNNN` non réutilisé ; mêmes champs que le devis ; totaux en direct |
| FA-2 | Modification | Toute donnée éditable, lignes comprises ; entrée `modification` |
| FA-3 | Changement de statut | Les 4 statuts `brouillon`, `envoyee`, `payee`, `en_attente` sont sélectionnables depuis la liste comme depuis le détail ; chaque changement est journalisé avec l'ancien et le nouveau statut |
| FA-4 | Duplication | Nouveau numéro, statut `brouillon`, date du jour, lignes copiées ; l'original est inchangé |

### 4.5 Génération PDF — `PDF`

Un seul générateur sert les devis et les factures.

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| PDF-1 | Logo de l'entreprise | Le logo enregistré est dessiné en en-tête ; sans logo, un monogramme est tracé à la place (jamais de zone vide ni d'erreur) |
| PDF-2 | Informations entreprise | Raison sociale, adresse, ville, pays, téléphone, e-mail, identifiant fiscal |
| PDF-3 | Informations client | Bloc « Facturé à » : nom, contact, adresse, ville, téléphone, e-mail |
| PDF-4 | Tableau des prestations | Une ligne par prestation : désignation, quantité, prix unitaire, montant |
| PDF-5 | Calcul automatique | Sous-total, remise, taxe et total repris de `money.js` — jamais recalculés dans le PDF |
| PDF-6 | QR Code | QR intégré au document (voir `QR`) |
| PDF-7 | Informations Mobile Money | Chaque compte enregistré est listé : opérateur, numéro, titulaire |
| PDF-8 | Design professionnel | En-tête coloré, typographie hiérarchisée, tableau zébré, pied de page numéroté ; document A4 lisible en noir et blanc |

### 4.6 QR Code — `QR`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| QR-1 | Génération automatique | Produit sans action de l'utilisateur, à l'écran comme dans le PDF |
| QR-2 | Contenu utile | Charge utile lisible contenant type et numéro du document, entreprise, client, montant total, devise, échéance et coordonnées Mobile Money par défaut |

### 4.7 Mobile Money — `MM`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| MM-1 | Opérateurs supportés | Orange Money, MTN Mobile Money, Moov Money, Airtel Money — chacun avec libellé et couleur propres |
| MM-2 | Comptes multiples | L'utilisateur ajoute, modifie et supprime autant de comptes que voulu ; un compte est marqué par défaut et sert au QR ; désigner un nouveau défaut retire le précédent |

### 4.8 Devises — `DEV`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| DEV-1 | XOF | Unique devise du MVP, sans décimale, formatée `1 234 567 FCFA` partout — écran et PDF |

### 4.9 Partage — `PA`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| PA-1 | Téléchargement du PDF | Bouton produisant un fichier nommé `Facture_FAC-2026-0001.pdf` ; entrée `telechargement` journalisée |
| PA-2 | Partage WhatsApp | Ouvre `wa.me` avec un message pré-rempli (type, numéro, client, montant, échéance, Mobile Money) ; pré-rempli avec le téléphone du client s'il existe ; entrée `partage` journalisée |
| PA-3 | Partage du fichier PDF | Quand le navigateur sait joindre un fichier (cas des mobiles), le PDF lui-même est transmis via la feuille de partage du système ; sinon repli automatique sur PA-2. Le canal retenu figure dans le journal ; une annulation par l'utilisateur ne journalise rien |

### 4.10 Historique — `HI`

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| HI-1 | Actions journalisées | `creation`, `modification`, `suppression`, `telechargement`, `partage` sont enregistrées — plus `duplication`, `conversion`, `changement_statut` |
| HI-2 | Consultation | Écran dédié, tri antéchronologique, filtres par type d'action et par type d'entité |
| HI-3 | Fiabilité | Le journal est écrit dans la même transaction que la donnée : aucune action métier réussie sans entrée correspondante |

---

## 5. Exigences non fonctionnelles

- **Hors ligne** : l'application fonctionne sans réseau une fois chargée ; aucun appel réseau n'est nécessaire pour créer un document, générer un PDF ou un QR.
- **Mobile d'abord** : utilisable à partir de 360 px de large ; les tableaux défilent horizontalement sans jamais faire déborder la page.
- **Aucune donnée sortante** : PDF et QR sont générés dans le navigateur ; le partage WhatsApp est la seule sortie, déclenchée explicitement par l'utilisateur.
- **Intégrité** : un numéro de document n'est jamais réattribué, même après suppression.
- **Langue** : interface intégralement en français.

---

## 6. Structure du code

```
docs/PRD.md              ce document
docs/CONFORMITE.md       rapport de vérification, exigence par exigence
index.html
src/
  main.jsx               point d'entrée
  App.jsx                état global, navigation, modales
  styles/tokens.css      couleurs, espacements, rayons, ombres, typographie
  styles/app.css         composants et écrans
  lib/
    storage.js           accès localStorage, seed, journal transactionnel
    actions.js           mutations métier, toutes journalisées via commit()
    money.js             calculs de totaux et formatage XOF
    documents.js         numérotation, duplication, conversion devis → facture
    selectors.js         filtres et agrégats purs (recherche, statistiques)
    mobileMoney.js       catalogue des opérateurs
    qr.js                génération du QR
    pdf.js               génération du PDF
    share.js             téléchargement et partage WhatsApp
    format.js            dates, normalisation de texte pour la recherche
  components/
    Bits.jsx             Button, Card, Modal, Field, Badge, Toasts…
    Icons.jsx            icônes SVG en ligne
  screens/
    DashboardScreen.jsx
    ClientsScreen.jsx    liste, formulaire et fiche client
    DocumentsScreen.jsx  liste des devis et des factures
    DocumentForm.jsx     formulaire commun devis/facture
    DocumentDetail.jsx   détail + actions PDF/QR/partage
    HistoryScreen.jsx
    SettingsScreen.jsx   entreprise, logo, comptes Mobile Money
tests/
  core.test.mjs          tests du noyau métier (calculs, numérotation, conversion, journal)
scripts/
  verify.mjs             parcours navigateur vérifiant les exigences du PRD
  inspect-pdf.mjs        extraction du texte d'un PDF généré pour contrôle
```

Les sélecteurs et les mutations sont volontairement séparés du JSX : ils sont
ainsi testables directement par `node --test`, sans moteur de rendu.

---

## 7. Définition de « terminé »

Une exigence est considérée terminée quand :

1. le code correspondant est écrit et intégré à l'application ;
2. `npm run build` réussit sans erreur ;
3. le critère d'acceptation est vérifié — par un test automatisé pour le noyau métier, par un parcours navigateur réel pour l'interface ;
4. la ligne correspondante de `docs/CONFORMITE.md` porte le résultat observé, pas une intention.
