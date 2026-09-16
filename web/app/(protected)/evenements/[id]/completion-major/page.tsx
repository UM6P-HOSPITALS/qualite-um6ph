"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

const DESTINATAIRES = [
  "Médecin Spécialiste Concerné",
  "Surveillant",
  "Service Qualité et Gestion des Risques",
  "Direction Médicale",
];

interface EventDetail {
  numero_suivi: string;
  signalement_effectue_a: string[] | null;
  visa_major: string | null;
}

export default function CompletionMajorPage() {
  const params = useParams();
  const eventId = params.id;

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [destinataires, setDestinataires] = useState<string[]>([]);
  const [autreDestinataire, setAutreDestinataire] = useState("");
  const [visa, setVisa] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    apiFetch(`/events/${eventId}`).then(setEvent).catch((err) => setError(err.message));
  }, [eventId]);

  function toggle(d: string) {
    setDestinataires((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  async function handleSubmit() {
    setError("");
    setMessage("");
    try {
      const final = [...destinataires];
      if (autreDestinataire.trim()) final.push(`Autre : ${autreDestinataire.trim()}`);

      await apiFetch(`/events/${eventId}/major-completion`, {
        method: "PATCH",
        body: JSON.stringify({ signalement_effectue_a: final, visa }),
      });
      setMessage("Section complétée avec succès.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (!event) return <div>Chargement...</div>;

  return (
    <>
      <AppHeader title="Complétion par le major du service" />
      <div style={{ maxWidth: 850, margin: "1rem auto 0" }}>
        <BackButton />
      </div>

      <div className="official-form">
        <div className="official-form-body" style={{ paddingBottom: 0 }}>
          <h3 style={{ fontFamily: "sans-serif" }}>{event.numero_suivi}</h3>
        </div>

        {event.visa_major ? (
          <div className="official-form-footer">
            <p className="success" style={{ fontFamily: "sans-serif" }}>
              Déjà complétée — Visa : <strong>{event.visa_major}</strong>
            </p>
            <p>Signalement effectué à : {event.signalement_effectue_a?.join(", ")}</p>
          </div>
        ) : (
          <div className="official-form-footer">
            <strong>À renseigner par le major du service :</strong>

            <p className="official-form-bullet">Signalement effectué à :</p>
            <div className="official-form-checkbox-grid">
              {DESTINATAIRES.map((d) => (
                <label key={d}>
                  <input type="checkbox" checked={destinataires.includes(d)} onChange={() => toggle(d)} />
                  {d}
                </label>
              ))}
              <label>
                Autre :
                <input
                  type="text"
                  value={autreDestinataire}
                  onChange={(e) => setAutreDestinataire(e.target.value)}
                  style={{ border: "none", borderBottom: "1px dotted #666", flex: 1, marginLeft: "0.4rem" }}
                />
              </label>
            </div>

            <div className="official-form-visa-row">
              <strong>Visa :</strong>
              <input
                type="text"
                value={visa}
                onChange={(e) => setVisa(e.target.value)}
                style={{ border: "none", borderBottom: "1px dotted #666", padding: "0.2rem" }}
                required
              />
            </div>

            {error && <p className="error" style={{ fontFamily: "sans-serif" }}>{error}</p>}
            {message && <p className="success" style={{ fontFamily: "sans-serif" }}>{message}</p>}

            <div className="official-form-actions">
              <button className="btn-primary" onClick={handleSubmit} style={{ fontFamily: "sans-serif" }}>
                Valider
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}