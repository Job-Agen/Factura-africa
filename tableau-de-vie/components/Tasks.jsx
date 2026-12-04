"use client";

import { useState } from "react";
import { addDays, dayKey, fromKey, uid } from "../lib/dates";

export default function Tasks({ state, today, update }) {
  const [text, setText] = useState("");
  const list = state.tasks[today] ?? [];
  const yesterday = dayKey(addDays(fromKey(today), -1));
  const leftovers = (state.tasks[yesterday] ?? []).filter((t) => !t.done);
  const done = list.filter((t) => t.done).length;

  const setList = (fn) =>
    update((s) => ({ ...s, tasks: { ...s.tasks, [today]: fn(s.tasks[today] ?? []) } }));

  const add = (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setList((l) => [...l, { id: uid(), text: v, done: false }]);
    setText("");
  };

  const carryOver = () =>
    update((s) => {
      const moving = (s.tasks[yesterday] ?? []).filter((t) => !t.done);
      return {
        ...s,
        tasks: {
          ...s.tasks,
          [yesterday]: (s.tasks[yesterday] ?? []).filter((t) => t.done),
          [today]: [...(s.tasks[today] ?? []), ...moving.map((t) => ({ ...t, id: uid() }))],
        },
      };
    });

  return (
    <section className="card tasks">
      <div className="card-head">
        <h2>Tâches du jour</h2>
        <span className="pill">{done}/{list.length}</span>
      </div>
      {list.length > 0 && (
        <div className="bar"><span style={{ width: `${(done / list.length) * 100}%` }} /></div>
      )}
      <form onSubmit={add} className="row">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ajouter une tâche…" aria-label="Nouvelle tâche" />
        <button type="submit">Ajouter</button>
      </form>
      {leftovers.length > 0 && (
        <button className="ghost small" onClick={carryOver}>
          ↪ Reporter {leftovers.length} tâche{leftovers.length > 1 ? "s" : ""} non faite{leftovers.length > 1 ? "s" : ""} d'hier
        </button>
      )}
      <ul className="list">
        {list.length === 0 && <li className="empty">Rien de prévu pour l'instant.</li>}
        {list.map((t) => (
          <li key={t.id} className={t.done ? "done" : ""}>
            <label>
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => setList((l) => l.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
              />
              <span>{t.text}</span>
            </label>
            <button className="icon" aria-label={`Supprimer ${t.text}`} onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}>×</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
