import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIcs, occurrences } from "../lib/ics.js";

const ics = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "UID:a1",
  "SUMMARY:Réunion d\\, équipe",
  "LOCATION:Bureau",
  "DTSTART:20261204T090000Z",
  "DTEND:20261204T100000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:a2",
  "SUMMARY:Anniversaire",
  "DTSTART;VALUE=DATE:20261210",
  "DTEND;VALUE=DATE:20261211",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:a3",
  "SUMMARY:Sport du lundi et",
  "  jeudi",
  "DTSTART;TZID=Africa/Abidjan:20261130T180000",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,TH;COUNT=4",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

test("lit les événements, les dates et les lignes repliées", () => {
  const evs = parseIcs(ics);
  assert.equal(evs.length, 3);
  assert.equal(evs[0].title, "Réunion d, équipe");
  assert.equal(evs[0].location, "Bureau");
  assert.equal(new Date(evs[0].start).toISOString(), "2026-12-04T09:00:00.000Z");
  assert.equal(evs[1].allDay, true);
  assert.equal(evs[2].title, "Sport du lundi et jeudi");
  assert.deepEqual(evs[2].rrule, { FREQ: "WEEKLY", BYDAY: "MO,TH", COUNT: "4" });
});

test("développe les récurrences hebdomadaires avec BYDAY et COUNT", () => {
  const evs = parseIcs(ics).filter((e) => e.uid === "a3");
  const occ = occurrences(evs, new Date(2026, 10, 1), new Date(2027, 0, 31));
  assert.deepEqual(
    occ.map((o) => `${o.start.getMonth() + 1}/${o.start.getDate()} ${o.start.getHours()}h`),
    ["11/30 18h", "12/3 18h", "12/7 18h", "12/10 18h"],
  );
});

test("filtre par fenêtre de dates", () => {
  const occ = occurrences(parseIcs(ics), new Date(2026, 11, 8), new Date(2026, 11, 12));
  assert.deepEqual(occ.map((o) => o.uid), ["a2", "a3"]);
});
