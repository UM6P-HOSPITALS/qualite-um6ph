"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

interface EventDetail {
  numero_suivi: string;
  date_evenement: string;
  lieu: string;
  service_nom: string;
  professionnel_identifiant: string | null;
  contact_professionnel: string | null;
  categorie: string[] | null;
  description: string;
  gravite: string;
  actions_immediates: string | null;
  signalement_effectue_a: string[] | null;
  visa_major: string | null;
  statut: string;
}

const GRAVITE_LABELS: Record<string, string> = {
  mineur: "Mineur",
  majeur: "Majeur",
  grave: "Grave",
};

export default function EventDetailsCard({ eventId }: { eventId: string | string[] }) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(`/events/${eventId}`).then(setEvent).catch((err) => setError(err.message));
  }, [eventId]);

  if (error) return <p className="error">{error}</p>;
  if (!event) return <div>Chargement...</div>;

  return (
    <div className="card">
      <h2>{event.numero_suivi}</h2>
      <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>Statut : {event.statut}</p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.5rem 1.5rem",
          fontSize: "0.9rem",
          margin: "1rem 0",
        }}
      >
        <div><strong>Date de l'événement :</strong> {new Date(event.date_evenement).toLocaleString()}</div>
        <div><strong>Lieu :</strong> {event.lieu}</div>
        <div><strong>Service :</strong> {event.service_nom}</div>
        <div><strong>Gravité :</strong> {GRAVITE_LABELS[event.gravite] || event.gravite}</div>
        {event.professionnel_identifiant && (
          <div><strong>Professionnel ayant identifié :</strong> {event.professionnel_identifiant}</div>
        )}
        {event.contact_professionnel && (
          <div><strong>Contact :</strong> {event.contact_professionnel}</div>
        )}
      </div>

      {event.categorie && event.categorie.length > 0 && (
        <div style={{ marginBottom: "1rem" }}>
          <strong style={{ fontSize: "0.9rem" }}>Catégorie(s) :</strong>
          <ul style={{ margin: "0.3rem 0 0", fontSize: "0.85rem" }}>
            {event.categorie.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ marginBottom: "1rem" }}>
        <strong style={{ fontSize: "0.9rem" }}>Description factuelle et objective :</strong>
        <p style={{ margin: "0.3rem 0 0", fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>{event.description}</p>
      </div>

      {event.actions_immediates && (
        <div style={{ marginBottom: "1rem" }}>
          <strong style={{ fontSize: "0.9rem" }}>Mesures correctives entreprises :</strong>
          <p style={{ margin: "0.3rem 0 0", fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>
            {event.actions_immediates}
          </p>
        </div>
      )}

      <div
        style={{
          marginTop: "1rem",
          padding: "0.85rem",
          borderRadius: 8,
          background: event.visa_major ? "rgba(57,181,74,0.08)" : "#f9fafb",
          border: event.visa_major ? "1px solid rgba(57,181,74,0.3)" : "1px solid #e5e7eb",
        }}
      >
        <strong style={{ fontSize: "0.85rem" }}>À renseigner par le major du service :</strong>
        {event.visa_major ? (
          <p style={{ margin: "0.3rem 0 0", fontSize: "0.85rem" }}>
            Signalement effectué à : {event.signalement_effectue_a?.join(", ")} — Visa :{" "}
            <strong>{event.visa_major}</strong>
          </p>
        ) : (
          <p style={{ margin: "0.3rem 0 0", fontSize: "0.85rem", color: "#9ca3af" }}>Pas encore complétée.</p>
        )}
      </div>
    </div>
  );
}