"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import EventDetailsCard from "@/components/EventDetailsCard";

interface Action {
  id: number;
  event_id: number;
  description: string;
  responsable_email: string;
  echeance: string;
  priorite: string;
  criticite: string;
  statut: string;
  date_creation: string;
}

export default function ActionsPage() {
  const params = useParams();
  const eventId = params.id as string;

  const [actions, setActions] = useState<Action[]>([]);
  const [description, setDescription] = useState("");
  const [responsableEmail, setResponsableEmail] = useState("");
  const [echeance, setEcheance] = useState("");
  const [priorite, setPriorite] = useState("moyenne");
  const [criticite, setCriticite] = useState("mineure");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function load() {
    apiFetch(`/events/${eventId}/actions`).then(setActions).catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, [eventId]);

  async function handleCreate() {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/events/${eventId}/actions`, {
        method: "POST",
        body: JSON.stringify({
          description,
          responsable_email: responsableEmail,
          echeance,
          priorite,
          criticite,
        }),
      });
      setMessage("Action créée.");
      setDescription("");
      setResponsableEmail("");
      setEcheance("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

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
      <AppHeader title="Actions correctives" />
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
        <BackButton />

        <EventDetailsCard eventId={eventId} />

        <div className="card" style={{ marginTop: "1rem" }}>
          <h2>Nouvelle action</h2>
          <div className="field">
            <label>Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
          <div className="field">
            <label>Responsable (email)</label>
            <input value={responsableEmail} onChange={(e) => setResponsableEmail(e.target.value)} />
          </div>
          <div className="field">
            <label>Échéance</label>
            <input type="datetime-local" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
          </div>
          <div className="field">
            <label>Priorité</label>
            <select value={priorite} onChange={(e) => setPriorite(e.target.value)}>
              <option value="basse">Basse</option>
              <option value="moyenne">Moyenne</option>
              <option value="haute">Haute</option>
            </select>
          </div>
          <div className="field">
            <label>Criticité</label>
            <select value={criticite} onChange={(e) => setCriticite(e.target.value)}>
              <option value="mineure">Mineure</option>
              <option value="majeure">Majeure</option>
              <option value="critique">Critique</option>
            </select>
          </div>
          {error && <p className="error">{error}</p>}
          {message && <p className="success">{message}</p>}
          <button className="btn-primary" onClick={handleCreate}>
            Créer l'action
          </button>
        </div>

        <div style={{ marginTop: "1.5rem" }}>
          <h3>Actions existantes</h3>
          {actions.map((a) => (
            <div key={a.id} className="card" style={{ margin: "1rem 0" }}>
              <p style={{ fontWeight: 600 }}>{a.description}</p>
              <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>
                Responsable : {a.responsable_email} — Échéance : {new Date(a.echeance).toLocaleString()}
              </p>
              <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>
                Priorité : {a.priorite} — Criticité : {a.criticite}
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
      </div>
    </>
  );
}