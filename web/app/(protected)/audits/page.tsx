"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface Service {
  id: number;
  nom: string;
}

interface AuditProgram {
  id: number;
  annee: number;
  service_nom: string | null;
  processus: string | null;
  thematique: string | null;
  responsable_email: string;
  date_debut_prevue: string;
  date_fin_prevue: string;
  statut: string;
  notes: string | null;
}

export default function AuditsPage() {
  const [programs, setPrograms] = useState<AuditProgram[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [isQualite, setIsQualite] = useState(false);
  const [showCloture, setShowCloture] = useState(false);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [cibleType, setCibleType] = useState<"service" | "processus" | "thematique">("service");
  const [serviceId, setServiceId] = useState<number | "">("");
  const [processus, setProcessus] = useState("");
  const [thematique, setThematique] = useState("");
  const [responsableEmail, setResponsableEmail] = useState("");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDateDebut, setEditDateDebut] = useState("");
  const [editDateFin, setEditDateFin] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editResponsable, setEditResponsable] = useState("");

  function load() {
    apiFetch("/audits/programs").then(setPrograms).catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
    apiFetch("/documents/services").then(setServices).catch(() => {});
    apiFetch("/auth/me")
      .then((me: any) => {
        const hasQualite = (me.roles || []).some((r: any) => r.role === "qualite");
        setIsQualite(hasQualite);
      })
      .catch(() => {});
  }, []);

  async function handleCreate() {
    setError("");
    setMessage("");
    try {
      await apiFetch("/audits/programs", {
        method: "POST",
        body: JSON.stringify({
          annee,
          service_id: cibleType === "service" && serviceId ? Number(serviceId) : null,
          processus: cibleType === "processus" ? processus : null,
          thematique: cibleType === "thematique" ? thematique : null,
          responsable_email: responsableEmail,
          date_debut_prevue: dateDebut,
          date_fin_prevue: dateFin,
          notes: notes || null,
        }),
      });
      setMessage("Programme d'audit créé.");
      setResponsableEmail("");
      setDateDebut("");
      setDateFin("");
      setNotes("");
      setProcessus("");
      setThematique("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleUpdateStatut(id: number, statut: string) {
    setError("");
    try {
      await apiFetch(`/audits/programs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ statut }),
      });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function startEdit(p: AuditProgram) {
    setEditingId(p.id);
    setEditDateDebut(p.date_debut_prevue);
    setEditDateFin(p.date_fin_prevue);
    setEditNotes(p.notes || "");
    setEditResponsable(p.responsable_email);
  }

  async function handleSaveEdit(id: number) {
    setError("");
    try {
      await apiFetch(`/audits/programs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          date_debut_prevue: editDateDebut,
          date_fin_prevue: editDateFin,
          notes: editNotes || null,
        }),
      });
      if (editResponsable) {
        await apiFetch(`/audits/programs/${id}/responsable`, {
          method: "PATCH",
          body: JSON.stringify({ responsable_email: editResponsable }),
        });
      }
      setEditingId(null);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCloseAudit(id: number) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/audits/programs/${id}/close`, { method: "PATCH" });
      setMessage("Audit clôturé avec succès.");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function downloadReport(id: number) {
    const token = localStorage.getItem("token");
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/audits/programs/${id}/report/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => res.blob())
      .then((blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `rapport_audit_${id}.pdf`;
        a.click();
      });
  }

  const filteredPrograms = showCloture
    ? programs.filter((p) => p.statut === "realise")
    : programs.filter((p) => p.statut !== "realise");

  return (
    <>
      <AppHeader title="Programme d'audits" />
      <div style={{ maxWidth: 800, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 800, margin: "1rem auto 2rem", padding: "0 1rem" }}>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
          <button
            className="btn-primary"
            style={{ background: showCloture ? "#00543f" : "#6b7280" }}
            onClick={() => setShowCloture(!showCloture)}
          >
            {showCloture ? "Voir les actifs" : "Voir les clôturés"}
          </button>
          <Link href="/audits/mes-actions">
            <button className="btn-primary" style={{ background: "#6b7280" }}>
              Mes actions d'audit
            </button>
          </Link>
          <Link href="/audits/dashboard">
            <button className="btn-primary" style={{ background: "#6b7280" }}>
              Dashboard
            </button>
          </Link>
        </div>

        {isQualite && (
          <div className="card">
            <h2>Nouveau programme d'audit</h2>

            <div className="field">
              <label>Année</label>
              <input type="number" value={annee} onChange={(e) => setAnnee(Number(e.target.value))} />
            </div>

            <div className="field">
              <label>Cible</label>
              <select value={cibleType} onChange={(e) => setCibleType(e.target.value as any)}>
                <option value="service">Service</option>
                <option value="processus">Processus</option>
                <option value="thematique">Thématique</option>
              </select>
            </div>

            {cibleType === "service" && (
              <div className="field">
                <label>Service</label>
                <select value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))}>
                  <option value="">-- Choisir --</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>{s.nom}</option>
                  ))}
                </select>
              </div>
            )}
            {cibleType === "processus" && (
              <div className="field">
                <label>Processus</label>
                <input value={processus} onChange={(e) => setProcessus(e.target.value)} />
              </div>
            )}
            {cibleType === "thematique" && (
              <div className="field">
                <label>Thématique</label>
                <input value={thematique} onChange={(e) => setThematique(e.target.value)} />
              </div>
            )}

            <div className="field">
              <label>Responsable (email)</label>
              <input value={responsableEmail} onChange={(e) => setResponsableEmail(e.target.value)} />
            </div>

            <div className="field">
              <label>Date de début prévue</label>
              <input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
            </div>

            <div className="field">
              <label>Date de fin prévue</label>
              <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
            </div>

            <div className="field">
              <label>Notes (optionnel)</label>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>

            {error && <p className="error">{error}</p>}
            {message && <p className="success">{message}</p>}

            <button className="btn-primary" onClick={handleCreate}>
              Créer le programme
            </button>
          </div>
        )}

        <div style={{ marginTop: "1.5rem" }}>
          <h3>{showCloture ? "Audits clôturés" : "Programmes actifs"}</h3>
          {message && <p className="success">{message}</p>}
          {filteredPrograms.length === 0 && (
            <p>{showCloture ? "Aucun audit clôturé." : "Aucun programme actif."}</p>
          )}
          {filteredPrograms.map((p) => (
            <div key={p.id} className="card" style={{ margin: "1rem 0" }}>
              <p style={{ fontWeight: 600 }}>
                {p.annee} — {p.service_nom || p.processus || p.thematique}
              </p>

              {editingId === p.id ? (
                <>
                  <div className="field">
                    <label>Responsable (email)</label>
                    <input value={editResponsable} onChange={(e) => setEditResponsable(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Date de début</label>
                    <input type="date" value={editDateDebut} onChange={(e) => setEditDateDebut(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Date de fin</label>
                    <input type="date" value={editDateFin} onChange={(e) => setEditDateFin(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Notes</label>
                    <textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={2} />
                  </div>
                  {error && <p className="error">{error}</p>}
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button className="btn-primary" onClick={() => handleSaveEdit(p.id)}>
                      Enregistrer
                    </button>
                    <button
                      className="btn-primary"
                      style={{ background: "#9ca3af" }}
                      onClick={() => setEditingId(null)}
                    >
                      Annuler
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>
                    Responsable : {p.responsable_email} — Du {new Date(p.date_debut_prevue).toLocaleDateString()} au{" "}
                    {new Date(p.date_fin_prevue).toLocaleDateString()}
                  </p>
                  {p.notes && <p style={{ fontSize: "0.85rem" }}>{p.notes}</p>}
                  <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                    <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Statut :</label>
                    {isQualite ? (
                      <>
                        <select value={p.statut} onChange={(e) => handleUpdateStatut(p.id, e.target.value)}>
                          <option value="planifie">Planifié</option>
                          <option value="en_cours">En cours</option>
                          <option value="realise">Réalisé</option>
                        </select>
                        <button
                          className="btn-primary"
                          style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}
                          onClick={() => startEdit(p)}
                        >
                          Modifier
                        </button>
                        {p.statut !== "realise" && (
                          <button
                            className="btn-primary"
                            style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}
                            onClick={() => handleCloseAudit(p.id)}
                          >
                            Clôturer
                          </button>
                        )}
                      </>
                    ) : (
                      <span
                        style={{
                          fontSize: "0.85rem",
                          padding: "0.3rem 0.7rem",
                          background: "#f3f4f6",
                          borderRadius: 6,
                          color: "#6b7280",
                        }}
                      >
                        {p.statut === "planifie" ? "Planifié" : p.statut === "en_cours" ? "En cours" : "Réalisé"}
                      </span>
                    )}
                    <Link href={`/audits/${p.id}/grille`}>
                      <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}>
                        Grille d'audit
                      </button>
                    </Link>
                    <button
                      className="btn-primary"
                      style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem", background: "#6b7280" }}
                      onClick={() => downloadReport(p.id)}
                    >
                      Rapport PDF
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}