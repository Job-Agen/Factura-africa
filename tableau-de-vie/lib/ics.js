// Lecteur .ics minimal : VEVENT avec SUMMARY, LOCATION, DTSTART, DTEND et RRULE simples.

function unfold(text) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescape(v) {
  return v.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
}

function parseLine(line) {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const [name, ...paramParts] = head.split(";");
  const params = {};
  for (const p of paramParts) {
    const [k, v] = p.split("=");
    if (k) params[k.toUpperCase()] = v;
  }
  return { name: name.toUpperCase(), params, value };
}

// Renvoie { date: ISO string, allDay: bool }
export function parseIcsDate(value, params = {}) {
  const v = value.trim();
  if (params.VALUE === "DATE" || /^\d{8}$/.test(v)) {
    const y = +v.slice(0, 4), m = +v.slice(4, 6) - 1, d = +v.slice(6, 8);
    return { date: new Date(y, m, d).toISOString(), allDay: true };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s = "0", z] = m;
  const date = z
    ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s))
    : new Date(+y, +mo - 1, +d, +h, +mi, +s); // TZID : interprété en heure locale
  return { date: date.toISOString(), allDay: false };
}

function parseRrule(value) {
  const r = {};
  for (const part of value.split(";")) {
    const [k, v] = part.split("=");
    if (k && v) r[k.toUpperCase()] = v;
  }
  return r;
}

export function parseIcs(text) {
  const events = [];
  let cur = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur && cur.start) {
        events.push({
          uid: cur.uid || `${cur.start}-${cur.title}`,
          title: cur.title || "(sans titre)",
          location: cur.location || "",
          start: cur.start,
          end: cur.end || null,
          allDay: !!cur.allDay,
          rrule: cur.rrule || null,
          exdates: cur.exdates || [],
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const p = parseLine(line);
    if (!p) continue;
    switch (p.name) {
      case "UID": cur.uid = p.value; break;
      case "SUMMARY": cur.title = unescape(p.value); break;
      case "LOCATION": cur.location = unescape(p.value); break;
      case "DTSTART": {
        const d = parseIcsDate(p.value, p.params);
        if (d) { cur.start = d.date; cur.allDay = d.allDay; }
        break;
      }
      case "DTEND": {
        const d = parseIcsDate(p.value, p.params);
        if (d) cur.end = d.date;
        break;
      }
      case "RRULE": cur.rrule = parseRrule(p.value); break;
      case "EXDATE": {
        cur.exdates = cur.exdates || [];
        for (const v of p.value.split(",")) {
          const d = parseIcsDate(v, p.params);
          if (d) cur.exdates.push(d.date);
        }
        break;
      }
    }
  }
  return events;
}

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// Développe les événements (y compris récurrents) entre deux dates.
export function occurrences(events, from, to, max = 500) {
  const out = [];
  for (const ev of events) {
    const start = new Date(ev.start);
    const dur = ev.end ? new Date(ev.end) - start : 0;
    const push = (s) => {
      const e = new Date(s.getTime() + dur);
      if (e >= from && s <= to && !ev.exdates?.some((x) => +new Date(x) === +s)) {
        out.push({ ...ev, start: s, end: ev.end ? e : null });
      }
    };
    if (!ev.rrule) { push(start); continue; }

    const r = ev.rrule;
    const freq = r.FREQ;
    const interval = Math.max(1, parseInt(r.INTERVAL || "1", 10));
    const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
    const until = r.UNTIL ? new Date(parseIcsDate(r.UNTIL)?.date ?? to) : null;
    const byDay = freq === "WEEKLY" && r.BYDAY
      ? r.BYDAY.split(",").map((d) => DAYS.indexOf(d.slice(-2))).filter((i) => i >= 0)
      : null;

    let n = 0;
    let guard = 0;
    let cursor = new Date(start);
    while (n < count && guard++ < 5000) {
      let batch;
      if (byDay) {
        // toutes les occurrences de la semaine du curseur
        const weekStart = new Date(cursor);
        weekStart.setDate(cursor.getDate() - cursor.getDay());
        batch = byDay.sort((a, b) => a - b).map((dow) => {
          const d = new Date(weekStart);
          d.setDate(weekStart.getDate() + dow);
          return d;
        }).filter((d) => d >= start);
      } else {
        batch = [new Date(cursor)];
      }
      let stop = false;
      for (const s of batch) {
        if (n >= count || (until && s > until) || s > to) { stop = true; break; }
        n++;
        push(s);
        if (out.length >= max) return out;
      }
      if (stop) break;
      if (freq === "DAILY") cursor.setDate(cursor.getDate() + interval);
      else if (freq === "WEEKLY") cursor.setDate(cursor.getDate() + 7 * interval);
      else if (freq === "MONTHLY") cursor.setMonth(cursor.getMonth() + interval);
      else if (freq === "YEARLY") cursor.setFullYear(cursor.getFullYear() + interval);
      else break;
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
