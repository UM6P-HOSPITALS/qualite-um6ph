"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface Action {
  id: number;
  event_id: number;
  description: string;
  echeance: string;
  priorite: string;
  criticite: string;
  statut: string;
}

export default function MesActionsPage() {
  const [actions, setActions] = useState<Action[]>([]);
  const [error, setError] = useState("");

  function load() {
    apiFetch("/events/actions/mine").then(setActions).catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function handleUpdateStatus(actionId: number, statut: string) {
    setError("");
    try {
      await apiFetch(`/events/actions/${actionId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ statut }),
      });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Mes actions" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
        {error && <p className="error">{error}</p>}
        {actions.length === 0 && <p>Aucune action assignée.</p>}
        {actions.map((a) => (
          <div key={a.id} className="card" style={{ margin: "1rem 0" }}>
            <p style={{ fontWeight: 600 }}>{a.description}</p>
            <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>
              Échéance : {new Date(a.echeance).toLocaleString()} — Priorité : {a.priorite} — Criticité : {a.criticite}
            </p>
            <div style={{ marginTop: "0.5rem" }}>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, marginRight: "0.5rem" }}>Statut :</label>
              <select value={a.statut} onChange={(e) => handleUpdateStatus(a.id, e.target.value)}>
                <option value="a_faire">À faire</option>
                <option value="en_cours">En cours</option>
                <option value="realisee">Réalisée</option>
              </select>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}