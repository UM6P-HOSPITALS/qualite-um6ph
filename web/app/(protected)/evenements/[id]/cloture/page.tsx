"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import EventDetailsCard from "@/components/EventDetailsCard";

export default function CloturePage() {
  const params = useParams();
  const eventId = params.id as string;

  const [evaluation, setEvaluation] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleEvaluate() {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/events/${eventId}/evaluate-efficacite`, {
        method: "PATCH",
        body: JSON.stringify({ contenu: evaluation }),
      });
      setMessage("Évaluation enregistrée.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleClose() {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/events/${eventId}/close`, { method: "PATCH" });
      setMessage("Événement clôturé.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Clôture de l'événement" />
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
        <BackButton />

        <EventDetailsCard eventId={eventId} />

        <div className="card" style={{ marginTop: "1rem" }}>
          <h3>Évaluation de l'efficacité des actions</h3>
          <div className="field">
            <label>Évaluation</label>
            <textarea value={evaluation} onChange={(e) => setEvaluation(e.target.value)} rows={4} />
          </div>
          <button className="btn-primary" onClick={handleEvaluate}>
            Enregistrer l'évaluation
          </button>
        </div>

        <div className="card" style={{ marginTop: "1rem" }}>
          <h3>Clôturer l'événement</h3>
          <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>
            L'évaluation d'efficacité doit être enregistrée avant de pouvoir clôturer.
          </p>
          {error && <p className="error">{error}</p>}
          {message && <p className="success">{message}</p>}
          <button className="btn-primary" onClick={handleClose}>
            Clôturer
          </button>
        </div>
      </div>
    </>
  );
}