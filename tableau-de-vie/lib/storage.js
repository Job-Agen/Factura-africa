// Les données restent dans le navigateur (localStorage). Rien n'est envoyé sur internet.
export const STORAGE_KEY = "tableau-de-vie:v1";

export function emptyState() {
  return {
    version: 1,
    tasks: {},      // { "2026-12-04": [{ id, text, done }] }
    habits: [],     // [{ id, name }]
    habitLog: {},   // { "2026-12-04": [habitId, ...] }
    goals: [],      // [{ id, title, progress (0-100), deadline }]
    events: [],     // événements lus dans le fichier .ics
    icsName: null,
    updatedAt: null,
  };
}

export function normalize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== "object") throw new Error("Fichier de sauvegarde invalide.");
  const out = { ...base };
  for (const k of Object.keys(base)) if (k in raw) out[k] = raw[k];
  if (typeof out.tasks !== "object" || Array.isArray(out.tasks)) out.tasks = {};
  if (!Array.isArray(out.habits)) out.habits = [];
  if (typeof out.habitLog !== "object" || Array.isArray(out.habitLog)) out.habitLog = {};
  if (!Array.isArray(out.goals)) out.goals = [];
  if (!Array.isArray(out.events)) out.events = [];
  return out;
}

export function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function save(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
