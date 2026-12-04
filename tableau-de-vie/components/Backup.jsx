"use client";

import { useRef } from "react";
import { normalize } from "../lib/storage";
import { dayKey } from "../lib/dates";

export default function Backup({ state, onRestore }) {
  const input = useRef(null);

  const download = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tableau-de-vie-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const restore = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = normalize(JSON.parse(await file.text()));
      if (confirm("Remplacer toutes les données actuelles par cette sauvegarde ?")) onRestore(data);
    } catch {
      alert("Ce fichier n'est pas une sauvegarde valide du tableau de bord.");
    }
  };

  return (
    <div className="row tight">
      <button onClick={download}>Sauvegarder</button>
      <button className="ghost" onClick={() => input.current?.click()}>Restaurer</button>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={restore} />
    </div>
  );
}
