"use client";

import { useRef, useState } from "react";
import { parseIcs, occurrences } from "../lib/ics";
import { addDays, dayKey, formatShort, formatTime } from "../lib/dates";

export default function Agenda({ state, update }) {
  const input = useRef(null);
  const [msg, setMsg] = useState("");

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const events = parseIcs(await file.text());
      if (events.length === 0) { setMsg("Aucun événement trouvé dans ce fichier."); return; }
      update((s) => ({ ...s, events, icsName: file.name }));
      setMsg(`${events.length} événement${events.length > 1 ? "s" : ""} importé${events.length > 1 ? "s" : ""}.`);
    } catch {
      setMsg("Impossible de lire ce fichier .ics.");
    }
  };

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = addDays(start, 14);
  const occ = occurrences(state.events, start, end);
  const groups = {};
  for (const o of occ) {
    const k = dayKey(o.start < start ? start : o.start);
    (groups[k] ??= []).push(o);
  }
  const todayKey = dayKey(start);

  return (
    <section className="card agenda">
      <div className="card-head">
        <h2>Agenda</h2>
        <div className="row tight">
          <button className="ghost small" onClick={() => input.current?.click()}>Importer un .ics</button>
          {state.events.length > 0 && (
            <button className="ghost small" onClick={() => confirm("Retirer l'agenda importé ?") && update((s) => ({ ...s, events: [], icsName: null }))}>Retirer</button>
          )}
        </div>
        <input ref={input} type="file" accept=".ics,text/calendar" hidden onChange={onFile} />
      </div>
      {state.icsName && <p className="muted small-text">Fichier : {state.icsName}</p>}
      {msg && <p className="note">{msg}</p>}
      {state.events.length === 0 ? (
        <p className="empty">
          Exportez votre agenda (Google Agenda, Outlook, Calendrier Apple) au format .ics, puis importez-le ici.
          Le fichier est lu dans votre navigateur, il n'est envoyé nulle part.
        </p>
      ) : Object.keys(groups).length === 0 ? (
        <p className="empty">Rien dans les 14 prochains jours.</p>
      ) : (
        <div className="days">
          {Object.entries(groups).map(([k, list]) => (
            <div key={k} className="day">
              <h3>{k === todayKey ? "Aujourd'hui" : formatShort(new Date(k + "T00:00"))}</h3>
              <ul>
                {list.map((o, i) => (
                  <li key={o.uid + i}>
                    <span className="time">{o.allDay ? "Journée" : formatTime(o.start)}</span>
                    <span>
                      {o.title}
                      {o.location && <small className="muted"> · {o.location}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
