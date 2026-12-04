# Tableau de bord de vie

Une app web Next.js pour voir au même endroit :

- **Tâches du jour** : ajouter, cocher, supprimer, reporter les tâches non faites d'hier
- **Habitudes** : à cocher sur les 7 derniers jours, avec la série en cours 🔥
- **Objectifs** : avancement en %, échéance facultative
- **Agenda** : import d'un fichier `.ics` (Google Agenda, Outlook, Apple), événements récurrents simples compris, 14 prochains jours
- **Évolution sur l'année** : calendrier coloré jour par jour + barres par mois
- **Enregistrement automatique** dans le navigateur, plus les boutons **Sauvegarder** (fichier .json) et **Restaurer**

Rien n'est envoyé sur internet : les données restent dans le `localStorage` du navigateur.

## Lancer

```bash
npm install
npm run dev     # http://localhost:3000
```

En production : `npm run build && npm start`. Tests du lecteur .ics : `npm test`.

## Limites connues

- Les heures avec fuseau (`TZID`) d'un .ics sont lues comme heure locale.
- Récurrences prises en charge : DAILY, WEEKLY (avec BYDAY), MONTHLY, YEARLY, avec INTERVAL, COUNT, UNTIL et EXDATE.
- Les données sont liées au navigateur : changer de navigateur ou vider ses données efface tout, d'où le bouton Sauvegarder.
