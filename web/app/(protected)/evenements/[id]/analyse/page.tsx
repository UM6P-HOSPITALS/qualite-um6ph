"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import EventDetailsCard from "@/components/EventDetailsCard";

interface AnalysisEntry {
  id: number;
  user_email: string;
  contenu: string;
  date: string;
}

interface Analyst {
  user_email: string;
  date_assignation: string;
}

export default function AnalysePage() {
  const params = useParams();
  const eventId = params.id as string;

  const [entries, setEntries] = useState<AnalysisEntry[]>([]);
  const [analysts, setAnalysts] = useState<Analyst[]>([]);
  const [newAnalystEmails, setNewAnalystEmails] = useState("");
  const [newEntry, setNewEntry] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function load() {
    apiFetch(`/events/${eventId}/analysts`).then(setAnalysts).catch(() => {});
    apiFetch(`/events/${eventId}/analysis`).then(setEntries).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [eventId]);

  async function handleAssignAnalysts() {
    setError("");
    setMessage("");
    try {
      const emails = newAnalystEmails
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);
      await apiFetch(`/events/${eventId}/assign-analysts`, {
        method: "PATCH",
        body: JSON.stringify({ analyst_emails: emails }),
      });
      setMessage("Analyste(s) désigné(s).");
      setNewAnalystEmails("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleAddEntry() {
    setError("");
    try {
      await apiFetch(`/events/${eventId}/analysis`, {
        method: "POST",
        body: JSON.stringify({ contenu: newEntry }),
      });
      setNewEntry("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Analyse de l'événement" />
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
        <BackButton />

        <EventDetailsCard eventId={eventId} />

        <div className="card" style={{ marginTop: "1rem" }}>
          <h3>Désigner des analystes</h3>
          <div className="field">
            <label>Emails (séparés par une virgule)</label>
            <input
              value={newAnalystEmails}
              onChange={(e) => setNewAnalystEmails(e.target.value)}
              placeholder="ex: redacteur@um6p-hospitals.ma, verificateur@um6p-hospitals.ma"
            />
          </div>
          <button className="btn-primary" onClick={handleAssignAnalysts}>
            Désigner
          </button>

          {error && <p className="error">{error}</p>}
          {message && <p className="success">{message}</p>}

          {analysts.length > 0 && (
            <div style={{ marginTop: "1rem" }}>
              <strong>Analystes assignés :</strong>
              <ul>
                {analysts.map((a, i) => (
                  <li key={i}>{a.user_email}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card" style={{ marginTop: "1rem" }}>
          <h3>Zone d'analyse</h3>
          {entries.map((e) => (
            <div key={e.id} style={{ marginBottom: "0.75rem", fontSize: "0.9rem" }}>
              <strong>{e.user_email}</strong> —{" "}
              <span style={{ color: "#9ca3af" }}>{new Date(e.date).toLocaleString()}</span>
              <p style={{ margin: "0.25rem 0" }}>{e.contenu}</p>
            </div>
          ))}

          <div className="field">
            <label>Ajouter une entrée d'analyse</label>
            <textarea value={newEntry} onChange={(e) => setNewEntry(e.target.value)} rows={3} />
          </div>
          <button className="btn-primary" onClick={handleAddEntry}>
            Ajouter
          </button>
        </div>
      </div>
    </>
  );
}