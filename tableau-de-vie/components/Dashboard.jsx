"use client";

import { useEffect, useRef, useState } from "react";
import { emptyState, load, save } from "../lib/storage";
import { dayKey, formatLong, formatTime } from "../lib/dates";
import Tasks from "./Tasks";
import Habits from "./Habits";
import Goals from "./Goals";
import Agenda from "./Agenda";
import Year from "./Year";
import Backup from "./Backup";

export default function Dashboard() {
  const [state, setState] = useState(null);
  const [today, setToday] = useState(() => dayKey());
  const [savedAt, setSavedAt] = useState(null);
  const first = useRef(true);

  // Chargement depuis le navigateur (après le premier rendu, pour éviter les écarts serveur/client)
  useEffect(() => {
    setState(load() ?? emptyState());
    const t = setInterval(() => setToday(dayKey()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Enregistrement automatique à chaque changement
  useEffect(() => {
    if (!state) return;
    if (first.current) { first.current = false; return; }
    try {
      save(state);
      setSavedAt(new Date());
    } catch {
      setSavedAt("error");
    }
  }, [state]);

  if (!state) return <main className="loading">Chargement…</main>;

  const update = (fn) => setState((s) => ({ ...fn(s), updatedAt: new Date().toISOString() }));

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <p className="eyebrow">Tableau de bord de vie</p>
          <h1>{capitalize(formatLong(new Date()))}</h1>
        </div>
        <div className="top-right">
          <span className="saved" aria-live="polite">
            {savedAt === "error"
              ? "⚠️ Enregistrement impossible"
              : savedAt
                ? `Enregistré à ${formatTime(savedAt)}`
                : "Enregistrement automatique"}
          </span>
          <Backup state={state} onRestore={(s) => setState(s)} />
        </div>
      </header>

      <div className="grid">
        <Tasks state={state} today={today} update={update} />
        <Habits state={state} today={today} update={update} />
        <Agenda state={state} update={update} />
        <Goals state={state} update={update} />
        <Year state={state} today={today} />
      </div>

      <footer className="foot">Vos données restent dans ce navigateur, sur votre ordinateur. Pensez à « Sauvegarder » de temps en temps.</footer>
    </main>
  );
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
