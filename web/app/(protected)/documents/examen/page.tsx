"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { natureLabel, splitEmails, typeLabel } from "@/lib/documents";

interface PendingRequest {
  id: number;
  document_id: number;
  intitule: string;
  nature: string;
  type_document: string;
  justification: string;
  demandeur_email: string;
  date: string;
  etape: "qualite" | "responsable";
  service_nom: string;
  responsable_email: string;
  demandeur_est_redacteur: boolean;
  demandeur_est_verificateur: boolean;
  redacteurs_proposes: string[];
  verificateurs_proposes: string[];
  noms: Record<string, string>;
}

// « Prénom Nom (email) » pour chaque email saisi, quand la personne est connue
function Personnes({ emails, noms }: { emails: string; noms: Record<string, string> }) {
  const liste = splitEmails(emails);
  if (liste.length === 0) return null;
  return (
    <p style={{ fontSize: "0.85rem", color: "#00543f", margin: "0.3rem 0 0" }}>
      {liste.map((e) => (noms[e] ? `${noms[e]} (${e})` : e)).join(" · ")}
    </p>
  );
}

function nomDemandeur(r: PendingRequest): string {
  const nom = r.noms[r.demandeur_email];
  return nom ? `${nom} (${r.demandeur_email})` : r.demandeur_email;
}

export default function ExamenPage() {
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const [redacteurs, setRedacteurs] = useState("");
  const [verificateurs, setVerificateurs] = useState("");
  const [approbateurs, setApprobateurs] = useState("");
  const [motif, setMotif] = useState("");

  function loadRequests() {
    apiFetch("/documents/requests/pending")
      .then((data: PendingRequest[]) => {
        // Valeurs par défaut si le serveur n'envoie pas encore ces champs
        setRequests(
          data.map((r) => ({
            ...r,
            noms: r.noms ?? {},
            redacteurs_proposes: r.redacteurs_proposes ?? [],
            verificateurs_proposes: r.verificateurs_proposes ?? [],
            demandeur_est_verificateur: r.demandeur_est_verificateur ?? false,
          }))
        );
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadRequests();
  }, []);

  function open(r: PendingRequest) {
    setOpenId(r.id);
    setError("");
    setMessage("");
    setMotif("");
    // Si le demandeur s'est déclaré rédacteur ou vérificateur, il est pré-rempli
    // dans le champ correspondant (modifiable par le responsable)
    setRedacteurs(r.redacteurs_proposes.join(", "));
    setVerificateurs(r.verificateurs_proposes.join(", "));
    setApprobateurs("");
  }

  async function run(fn: () => Promise<any>, okMessage: string) {
    setError("");
    setMessage("");
    try {
      await fn();
      setOpenId(null);
      setMessage(okMessage);
      loadRequests();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const qualiteAccept = (id: number) =>
    run(
      () => apiFetch(`/documents/requests/${id}/qualite-accept`, { method: "PATCH" }),
      "Demande accordée — transmise au responsable du service."
    );

  const qualiteReject = (id: number) =>
    run(
      () =>
        apiFetch(`/documents/requests/${id}/qualite-reject`, {
          method: "PATCH",
          body: JSON.stringify({ motif }),
        }),
      "Demande refusée — le demandeur a été notifié."
    );

  const responsableAccept = (id: number) =>
    run(
      () =>
        apiFetch(`/documents/requests/${id}/accept`, {
          method: "PATCH",
          body: JSON.stringify({
            redacteur_emails: splitEmails(redacteurs),
            verificateur_emails: splitEmails(verificateurs),
            approbateur_emails: splitEmails(approbateurs),
          }),
        }),
      "Demande acceptée — le rédacteur et le vérificateur ont été notifiés. Statut : en cours de rédaction."
    );

  const responsableReject = (id: number) =>
    run(
      () =>
        apiFetch(`/documents/requests/${id}/reject`, {
          method: "PATCH",
          body: JSON.stringify({ motif }),
        }),
      "Demande rejetée — le demandeur et le service Qualité ont été notifiés."
    );

  return (
    <>
      <AppHeader title="Examen des demandes" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>

      <div style={{ maxWidth: 700, margin: "1rem auto 2rem", padding: "0 1rem" }}>
        {error && <p className="error">{error}</p>}
        {message && <p className="success">{message}</p>}

        {loaded && requests.length === 0 && <p>Aucune demande en attente.</p>}

        {requests.map((r) => (
          <div key={r.id} className="card" style={{ margin: "1rem 0" }}>
            <div
              style={{
                display: "inline-block",
                fontSize: "0.75rem",
                fontWeight: 600,
                padding: "0.15rem 0.6rem",
                borderRadius: 999,
                marginBottom: "0.5rem",
                background: r.etape === "qualite" ? "#ecfdf5" : "#eff6ff",
                color: r.etape === "qualite" ? "#00543f" : "#1d4ed8",
              }}
            >
              {r.etape === "qualite" ? "Examen service Qualité" : "Examen responsable de service"}
            </div>
            <h3 style={{ marginTop: 0 }}>{r.intitule}</h3>
            <p>
              <strong>Nature :</strong> {natureLabel(r.nature)} — <strong>Type :</strong> {typeLabel(r.type_document)}
            </p>
            <p>
              <strong>Service :</strong> {r.service_nom} — <strong>Responsable :</strong> {r.responsable_email}
            </p>
            <p>
              <strong>Demandeur :</strong> {nomDemandeur(r)}
              {r.demandeur_est_redacteur && " — se propose comme rédacteur"}
              {r.demandeur_est_verificateur && " — se propose comme vérificateur"}
            </p>
            <p style={{ whiteSpace: "pre-wrap" }}>{r.justification}</p>

            {openId !== r.id ? (
              <button className="btn-primary" onClick={() => open(r)}>
                Examiner
              </button>
            ) : r.etape === "qualite" ? (
              <div style={{ marginTop: "1rem" }}>
                {(r.redacteurs_proposes.length > 0 || r.verificateurs_proposes.length > 0) && (
                  <p style={{ fontSize: "0.9rem", color: "#4b5563" }}>
                    Rédacteur(s) proposé(s) :{" "}
                    {r.redacteurs_proposes.map((e) => (r.noms[e] ? `${r.noms[e]} (${e})` : e)).join(", ") || "—"}
                    <br />
                    Vérificateur(s) proposé(s) :{" "}
                    {r.verificateurs_proposes.map((e) => (r.noms[e] ? `${r.noms[e]} (${e})` : e)).join(", ") || "—"}
                  </p>
                )}
                <button className="btn-primary" onClick={() => qualiteAccept(r.id)}>
                  Accorder et transmettre au responsable
                </button>

                <hr style={{ margin: "1.5rem 0" }} />

                <div className="field">
                  <label>Motif de refus</label>
                  <input value={motif} onChange={(e) => setMotif(e.target.value)} />
                </div>
                <button
                  className="btn-primary"
                  style={{ background: "#c0392b" }}
                  onClick={() => qualiteReject(r.id)}
                  disabled={!motif.trim()}
                >
                  Refuser
                </button>
              </div>
            ) : (
              <div style={{ marginTop: "1rem" }}>
                <div className="field">
                  <label>Rédacteur(s) (emails séparés par virgule)</label>
                  <input value={redacteurs} onChange={(e) => setRedacteurs(e.target.value)} />
                  <Personnes emails={redacteurs} noms={r.noms} />
                </div>
                <div className="field">
                  <label>Vérificateur(s) (emails séparés par virgule)</label>
                  <input value={verificateurs} onChange={(e) => setVerificateurs(e.target.value)} />
                  <Personnes emails={verificateurs} noms={r.noms} />
                </div>
                <div className="field">
                  <label>Approbateur(s) (optionnel)</label>
                  <input value={approbateurs} onChange={(e) => setApprobateurs(e.target.value)} />
                </div>

                <button className="btn-primary" onClick={() => responsableAccept(r.id)}>
                  Accepter
                </button>

                <hr style={{ margin: "1.5rem 0" }} />

                <div className="field">
                  <label>Motif de rejet</label>
                  <input value={motif} onChange={(e) => setMotif(e.target.value)} />
                </div>
                <button
                  className="btn-primary"
                  style={{ background: "#c0392b" }}
                  onClick={() => responsableReject(r.id)}
                  disabled={!motif.trim()}
                >
                  Rejeter
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
