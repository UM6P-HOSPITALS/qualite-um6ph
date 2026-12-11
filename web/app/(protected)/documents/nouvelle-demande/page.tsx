"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { NATURES, TYPES_PRINCIPAUX, TYPES_ASSOCIES, splitEmails } from "@/lib/documents";

type Profil = "redacteur" | "demandeur";

// « Vous êtes » : un rédacteur est pré-rempli comme rédacteur dans le
// formulaire du responsable de service ; un simple demandeur ne l'est pas.
const PROFILS: { value: Profil; label: string }[] = [
  { value: "redacteur", label: "Rédacteur" },
  { value: "demandeur", label: "Demandeur" },
];

function estServiceQualite(nom: string): boolean {
  return nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .includes("qualite");
}

interface Service {
  id: number;
  nom: string;
  responsable_email: string | null;
}

export default function NouvelleDemandePage() {
  const [services, setServices] = useState<Service[]>([]);

  const [nature, setNature] = useState("creation");
  const [typeDocument, setTypeDocument] = useState("procedure");
  const [intitule, setIntitule] = useState("");
  const [justification, setJustification] = useState("");
  const [profil, setProfil] = useState<Profil>("redacteur");
  const [serviceIds, setServiceIds] = useState<number[]>([]);
  const [verificateurs, setVerificateurs] = useState("");
  const [autresRedacteurs, setAutresRedacteurs] = useState("");

  const [error, setError] = useState("");
  const [successCount, setSuccessCount] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    apiFetch("/documents/services")
      .then(setServices)
      .catch((err) => setError(err.message));
  }, []);

  function toggleService(id: number) {
    setServiceIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  // Le service Qualité est toujours coché : toute demande passe d'abord par lui.
  const serviceQualite = services.find((s) => estServiceQualite(s.nom));
  const autresServices = services.filter((s) => s.id !== serviceQualite?.id);
  // Services concernés : ceux cochés en plus du service Qualité ; si aucun,
  // le document concerne le service Qualité lui-même.
  const concernes =
    serviceIds.length > 0 ? serviceIds : serviceQualite ? [serviceQualite.id] : [];
  const selected = services.filter((s) => concernes.includes(s.id));
  const sansResponsable = selected.filter((s) => !s.responsable_email);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessCount(0);

    if (concernes.length === 0) {
      setError("Choisissez au moins un service.");
      return;
    }
    if (sansResponsable.length > 0) {
      setError(
        `Aucun responsable configuré pour : ${sansResponsable.map((s) => s.nom).join(", ")}. Contactez le service Qualité.`
      );
      return;
    }

    setSending(true);
    try {
      await Promise.all(
        concernes.map((service_id) =>
          apiFetch("/documents/requests", {
            method: "POST",
            body: JSON.stringify({
              nature,
              type_document: typeDocument,
              intitule,
              justification,
              service_id,
              demandeur_est_redacteur: profil === "redacteur",
              demandeur_est_verificateur: false,
              redacteurs_supplementaires: splitEmails(autresRedacteurs),
              verificateur_emails: splitEmails(verificateurs),
            }),
          })
        )
      );
      setSuccessCount(concernes.length);
      setIntitule("");
      setJustification("");
      setServiceIds([]);
      setVerificateurs("");
      setAutresRedacteurs("");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <AppHeader title="Nouvelle demande" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>

      <form className="card" onSubmit={handleSubmit}>
        <h2>Nouvelle demande de document</h2>

        <div className="field">
          <label>Nature de la demande</label>
          <select value={nature} onChange={(e) => setNature(e.target.value)}>
            {NATURES.map((n) => (
              <option key={n.value} value={n.value}>
                {n.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Type de document</label>
          <select value={typeDocument} onChange={(e) => setTypeDocument(e.target.value)}>
            <optgroup label="Documents">
              {TYPES_PRINCIPAUX.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Documents associés">
              {TYPES_ASSOCIES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="field">
          <label>Intitulé du document</label>
          <input value={intitule} onChange={(e) => setIntitule(e.target.value)} required />
        </div>

        <div className="field">
          <label>Justification</label>
          <textarea value={justification} onChange={(e) => setJustification(e.target.value)} rows={4} required />
        </div>

        <div className="field">
          <label>Vous êtes</label>
          <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
            {PROFILS.map((p) => (
              <label
                key={p.value}
                style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 400 }}
              >
                <input
                  type="radio"
                  name="profil"
                  checked={profil === p.value}
                  onChange={() => setProfil(p.value)}
                />
                {p.label}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Service(s) concerné(s)</label>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
              gap: "0.5rem",
              border: "1px solid #ccc",
              borderRadius: 6,
              padding: "0.75rem",
            }}
          >
            {serviceQualite && (
              <label
                style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 400, color: "#00543f" }}
                title="Toute demande est d'abord examinée par le service Qualité"
              >
                <input type="checkbox" checked disabled readOnly />
                {serviceQualite.nom}
              </label>
            )}
            {autresServices.map((s) => (
              <label key={s.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                <input type="checkbox" checked={serviceIds.includes(s.id)} onChange={() => toggleService(s.id)} />
                {s.nom}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Responsable de service</label>
          {selected.length === 0 ? (
            <input value="" placeholder="Rempli automatiquement selon le service choisi" disabled readOnly />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              {selected.map((s) => (
                <input
                  key={s.id}
                  value={`${s.nom} — ${s.responsable_email ?? "aucun responsable configuré"}`}
                  disabled
                  readOnly
                  style={s.responsable_email ? undefined : { color: "#c0392b" }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <label>Email(s) du/des vérificateur(s) (optionnel)</label>
          <input
            value={verificateurs}
            onChange={(e) => setVerificateurs(e.target.value)}
            placeholder="verificateur@um6p-hospitals.ma, ..."
          />
        </div>

        <div className="field">
          <label>Email(s) d'un deuxième rédacteur ou plus (optionnel)</label>
          <input
            value={autresRedacteurs}
            onChange={(e) => setAutresRedacteurs(e.target.value)}
            placeholder="redacteur2@um6p-hospitals.ma, ..."
          />
        </div>

        {error && <p className="error">{error}</p>}
        {successCount > 0 && (
          <p className="success">
            {successCount > 1
              ? `${successCount} demandes soumises au service Qualité — statut : en attente d'examen.`
              : "Demande soumise au service Qualité avec succès — statut : en attente d'examen."}
          </p>
        )}

        <button className="btn-primary" type="submit" disabled={sending}>
          {sending ? "Envoi..." : "Soumettre la demande au service Qualité"}
        </button>
      </form>
    </>
  );
}
