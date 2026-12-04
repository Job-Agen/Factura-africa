"use client";

import { useState } from "react";
import { addDays, dayKey } from "../lib/dates";

const months = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// Score du jour : part des habitudes cochées et des tâches faites.
export function dayScore(state, key) {
  const habitIds = new Set(state.habits.map((h) => h.id));
  const checked = (state.habitLog[key] ?? []).filter((id) => habitIds.has(id)).length;
  const tasks = state.tasks[key] ?? [];
  const total = habitIds.size + tasks.length;
  const done = checked + tasks.filter((t) => t.done).length;
  const any = checked > 0 || tasks.length > 0;
  return { total, done, ratio: any && total ? done / total : null };
}

export default function Year({ state, today }) {
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const first = new Date(year, 0, 1);
  const last = new Date(year, 11, 31);
  // la grille commence le lundi
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));

  const weeks = [];
  for (let d = gridStart; d <= last; d = addDays(d, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  }

  let active = 0, perfect = 0, sum = 0, best = 0, run = 0;
  const monthly = Array.from({ length: 12 }, () => ({ sum: 0, n: 0 }));
  for (let d = first; d <= last && dayKey(d) <= today; d = addDays(d, 1)) {
    const { ratio } = dayScore(state, dayKey(d));
    if (ratio !== null) {
      active++; sum += ratio;
      monthly[d.getMonth()].sum += ratio; monthly[d.getMonth()].n++;
      if (ratio >= 1) perfect++;
      run = ratio >= 0.5 ? run + 1 : 0;
      best = Math.max(best, run);
    } else run = 0;
  }

  const level = (r) => (r === null ? 0 : r === 0 ? 1 : r < 0.34 ? 2 : r < 0.67 ? 3 : r < 1 ? 4 : 5);

  return (
    <section className="card year">
      <div className="card-head">
        <h2>Mon évolution sur l'année</h2>
        <div className="row tight">
          <button className="ghost small" aria-label="Année précédente" onClick={() => setYear(year - 1)}>‹</button>
          <strong>{year}</strong>
          <button className="ghost small" aria-label="Année suivante" onClick={() => setYear(year + 1)}>›</button>
        </div>
      </div>

      <div className="stats">
        <div><b>{active}</b><span>jours suivis</span></div>
        <div><b>{active ? Math.round((sum / active) * 100) : 0}%</b><span>réussite moyenne</span></div>
        <div><b>{perfect}</b><span>jours parfaits</span></div>
        <div><b>{best}</b><span>meilleure série (≥ 50 %)</span></div>
      </div>

      <div className="heat-scroll">
        <div className="heat" style={{ gridTemplateColumns: `repeat(${weeks.length}, 1fr)` }}>
          {weeks.map((w, wi) => (
            <div key={wi} className="heat-col">
              {w.map((d) => {
                const k = dayKey(d);
                const inYear = d.getFullYear() === year;
                const future = k > today;
                const s = inYear && !future ? dayScore(state, k) : { ratio: null, done: 0, total: 0 };
                return (
                  <span
                    key={k}
                    className={`cell l${level(s.ratio)} ${!inYear ? "out" : ""} ${k === today ? "now" : ""}`}
                    title={inYear ? `${d.toLocaleDateString("fr-FR")} : ${s.ratio === null ? "rien de noté" : `${s.done}/${s.total}`}` : ""}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="legend">
        <span>Moins</span>{[1, 2, 3, 4, 5].map((l) => <span key={l} className={`cell l${l}`} />)}<span>Plus</span>
      </div>

      <div className="months">
        {monthly.map((m, i) => {
          const pct = m.n ? Math.round((m.sum / m.n) * 100) : 0;
          return (
            <div key={i} className="month" title={`${months[i]} : ${m.n ? pct + " %" : "aucune donnée"}`}>
              <div className="month-bar"><span style={{ height: `${pct}%` }} /></div>
              <small>{months[i]}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
