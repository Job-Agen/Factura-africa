"use client";

import { useState } from "react";
import { addDays, dayKey, fromKey, uid } from "../lib/dates";

const short = new Intl.DateTimeFormat("fr-FR", { weekday: "narrow" });

export function streak(habitLog, habitId, today) {
  let n = 0;
  let d = fromKey(today);
  // la série continue même si aujourd'hui n'est pas encore coché
  if (!(habitLog[today] ?? []).includes(habitId)) d = addDays(d, -1);
  while ((habitLog[dayKey(d)] ?? []).includes(habitId)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export default function Habits({ state, today, update }) {
  const [name, setName] = useState("");
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(today), i - 6)));

  const toggle = (habitId, key) =>
    update((s) => {
      const cur = s.habitLog[key] ?? [];
      const next = cur.includes(habitId) ? cur.filter((h) => h !== habitId) : [...cur, habitId];
      return { ...s, habitLog: { ...s.habitLog, [key]: next } };
    });

  const add = (e) => {
    e.preventDefault();
    const v = name.trim();
    if (!v) return;
    update((s) => ({ ...s, habits: [...s.habits, { id: uid(), name: v }] }));
    setName("");
  };

  const remove = (h) => {
    if (!confirm(`Supprimer l'habitude « ${h.name} » ?`)) return;
    update((s) => ({ ...s, habits: s.habits.filter((x) => x.id !== h.id) }));
  };

  return (
    <section className="card habits">
      <div className="card-head">
        <h2>Habitudes</h2>
        <span className="pill">{(state.habitLog[today] ?? []).filter((id) => state.habits.some((h) => h.id === id)).length}/{state.habits.length} aujourd'hui</span>
      </div>
      <form onSubmit={add} className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle habitude (ex. lire 20 min)" aria-label="Nouvelle habitude" />
        <button type="submit">Ajouter</button>
      </form>
      {state.habits.length === 0 ? (
        <p className="empty">Ajoutez une première habitude à cocher chaque jour.</p>
      ) : (
        <table className="habit-table">
          <thead>
            <tr>
              <th />
              {days.map((k) => (
                <th key={k} className={k === today ? "is-today" : ""}>
                  {short.format(fromKey(k)).toUpperCase()}<small>{fromKey(k).getDate()}</small>
                </th>
              ))}
              <th title="Série en cours">🔥</th>
            </tr>
          </thead>
          <tbody>
            {state.habits.map((h) => (
              <tr key={h.id}>
                <td className="habit-name"><div>
                  <span>{h.name}</span>
                  <button className="icon" aria-label={`Supprimer ${h.name}`} onClick={() => remove(h)}>×</button>
                </div></td>
                {days.map((k) => {
                  const on = (state.habitLog[k] ?? []).includes(h.id);
                  return (
                    <td key={k}>
                      <button
                        className={`dot ${on ? "on" : ""} ${k === today ? "today" : ""}`}
                        aria-pressed={on}
                        aria-label={`${h.name}, ${k}`}
                        onClick={() => toggle(h.id, k)}
                      >{on ? "✓" : ""}</button>
                    </td>
                  );
                })}
                <td className="streak">{streak(state.habitLog, h.id, today)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
