"use client";

import { useState } from "react";
import { uid } from "../lib/dates";

const fmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export default function Goals({ state, update }) {
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");

  const add = (e) => {
    e.preventDefault();
    const v = title.trim();
    if (!v) return;
    update((s) => ({ ...s, goals: [...s.goals, { id: uid(), title: v, progress: 0, deadline: deadline || null }] }));
    setTitle("");
    setDeadline("");
  };

  const patch = (id, p) => update((s) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...p } : g)) }));

  return (
    <section className="card goals">
      <div className="card-head"><h2>Objectifs</h2></div>
      <form onSubmit={add} className="row wrap-row">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nouvel objectif" aria-label="Nouvel objectif" />
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Échéance (facultatif)" />
        <button type="submit">Ajouter</button>
      </form>
      <ul className="goal-list">
        {state.goals.length === 0 && <li className="empty">Quel objectif voulez-vous suivre cette année ?</li>}
        {state.goals.map((g) => (
          <li key={g.id} className={g.progress >= 100 ? "complete" : ""}>
            <div className="goal-top">
              <strong>{g.progress >= 100 ? "🏁 " : ""}{g.title}</strong>
              <button className="icon" aria-label={`Supprimer ${g.title}`} onClick={() => confirm(`Supprimer « ${g.title} » ?`) && update((s) => ({ ...s, goals: s.goals.filter((x) => x.id !== g.id) }))}>×</button>
            </div>
            <div className="goal-ctrl">
              <input
                type="range" min="0" max="100" step="5" value={g.progress}
                onChange={(e) => patch(g.id, { progress: Number(e.target.value) })}
                aria-label={`Avancement de ${g.title}`}
              />
              <span className="pct">{g.progress}%</span>
            </div>
            {g.deadline && <small className="muted">Échéance : {fmt.format(new Date(g.deadline + "T00:00"))}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}
