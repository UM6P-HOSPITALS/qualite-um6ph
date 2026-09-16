"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch, uploadFile } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface Criteria {
  id: number;
  libelle: string;
  ponderation: number;
}

interface Grid {
  id: number;
  program_id: number;
  nom: string;
  criteres: Criteria[];
}

interface Finding {
  id: number;
  criteria_id: number;
  conforme: boolean;
  classification: string | null;
  observation: string | null;
  preuves: string[] | null;
}

interface Conformite {
  points_obtenus: number;
  points_total: number;
  taux_conformite: number;
  nb_criteres_evalues: number;
  nb_criteres_total: number;
}

export default function GrillePage() {
  const params = useParams();
  const programId = params.programId as string;

  const [grids, setGrids] = useState<Grid[]>([]);
  const [selectedGrid, setSelectedGrid] = useState<Grid | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [conformite, setConformite] = useState<Conformite | null>(null);

  const [nomGrille, setNomGrille] = useState("");
  const [criteresDraft, setCriteresDraft] = useState([{ libelle: "", ponderation: 10 }]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function loadGrids() {
    apiFetch(`/audits/programs/${programId}/grids`).then(setGrids).catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadGrids();
  }, [programId]);

  function loadGridDetails(grid: Grid) {
    if (selectedGrid?.id === grid.id) {
      setSelectedGrid(null);
      return;
    }
    setSelectedGrid(grid);
    apiFetch(`/audits/grids/${grid.id}/findings`).then(setFindings).catch(() => {});
    apiFetch(`/audits/grids/${grid.id}/conformite`).then(setConformite).catch(() => {});
  }

  function refreshSelectedGrid() {
    if (selectedGrid) {
      apiFetch(`/audits/grids/${selectedGrid.id}/findings`).then(setFindings).catch(() => {});
      apiFetch(`/audits/grids/${selectedGrid.id}/conformite`).then(setConformite).catch(() => {});
    }
  }

  function addCritereDraft() {
    setCriteresDraft([...criteresDraft, { libelle: "", ponderation: 10 }]);
  }

  function updateCritereDraft(index: number, field: string, value: any) {
    const updated = [...criteresDraft];
    (updated[index] as any)[field] = value;
    setCriteresDraft(updated);
  }

  async function handleCreateGrid() {
    setError("");
    setMessage("");
    try {
      await apiFetch("/audits/grids", {
        method: "POST",
        body: JSON.stringify({
          program_id: Number(programId),
          nom: nomGrille,
          criteres: criteresDraft,
        }),
      });
      setMessage("Grille créée.");
      setNomGrille("");
      setCriteresDraft([{ libelle: "", ponderation: 10 }]);
      loadGrids();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Grille d'audit" />
      <div style={{ maxWidth: 800, margin: "2rem auto", padding: "0 1rem" }}>
        <BackButton />

        <div className="card">
          <h2>Créer une nouvelle grille</h2>
          <div className="field">
            <label>Nom de la grille</label>
            <input value={nomGrille} onChange={(e) => setNomGrille(e.target.value)} />
          </div>

          {criteresDraft.map((c, i) => (
            <div key={i} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem", alignItems: "center" }}>
              <input
                placeholder="Libellé du critère"
                value={c.libelle}
                onChange={(e) => updateCritereDraft(i, "libelle", e.target.value)}
                style={{ flex: 1, padding: "0.5rem", border: "1px solid #ccc", borderRadius: 4 }}
              />
              <input
                type="number"
                placeholder="Points"
                value={c.ponderation}
                onChange={(e) => updateCritereDraft(i, "ponderation", Number(e.target.value))}
                style={{ width: 80, padding: "0.5rem", border: "1px solid #ccc", borderRadius: 4 }}
              />
            </div>
          ))}
          <button className="btn-primary" onClick={addCritereDraft} style={{ marginRight: "0.75rem" }}>
            + Ajouter un critère
          </button>
          <button className="btn-primary" onClick={handleCreateGrid}>
            Créer la grille
          </button>

          {error && <p className="error">{error}</p>}
          {message && <p className="success">{message}</p>}
        </div>

        <div style={{ marginTop: "1.5rem" }}>
          <h3>Grilles existantes</h3>
          {grids.map((g) => (
            <button
              key={g.id}
              className="btn-primary"
              style={{ marginRight: "0.5rem", marginBottom: "0.5rem", background: selectedGrid?.id === g.id ? "#00543f" : "#6b7280" }}
              onClick={() => loadGridDetails(g)}
            >
              {g.nom}
            </button>
          ))}
        </div>

        {selectedGrid && (
          <div className="card" style={{ marginTop: "1.5rem" }}>
            <h3>{selectedGrid.nom}</h3>

            {conformite && (
              <div
                style={{
                  padding: "1rem",
                  background: "rgba(57,181,74,0.08)",
                  border: "1px solid rgba(57,181,74,0.3)",
                  borderRadius: 8,
                  marginBottom: "1.5rem",
                }}
              >
                <strong>Niveau de conformité : {conformite.taux_conformite}%</strong>
                <p style={{ fontSize: "0.85rem", color: "#6b7280", margin: "0.3rem 0 0" }}>
                  {conformite.points_obtenus} / {conformite.points_total} points —{" "}
                  {conformite.nb_criteres_evalues} / {conformite.nb_criteres_total} critères évalués
                </p>
              </div>
            )}

            {selectedGrid.criteres.map((c) => {
              const existing = findings.find((f) => f.criteria_id === c.id);
              return (
                <FindingRow
                  key={existing ? `finding-${existing.id}` : `new-${c.id}`}
                  gridId={selectedGrid.id}
                  criteria={c}
                  existing={existing}
                  onSaved={refreshSelectedGrid}
                />
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

function FindingRow({
  gridId,
  criteria,
  existing,
  onSaved,
}: {
  gridId: number;
  criteria: Criteria;
  existing: Finding | undefined;
  onSaved: () => void;
}) {
  const [conforme, setConforme] = useState(existing?.conforme ?? true);
  const [classification, setClassification] = useState(existing?.classification || "mineure");
  const [observation, setObservation] = useState(existing?.observation || "");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  async function handleSave() {
    setError("");
    try {
      const uploaded: string[] = existing?.preuves ? [...existing.preuves] : [];
      for (const file of files) {
        const result = await uploadFile(file);
        uploaded.push(result.stored_name);
      }

      await apiFetch(`/audits/grids/${gridId}/findings`, {
        method: "POST",
        body: JSON.stringify({
          criteria_id: criteria.id,
          conforme,
          classification: conforme ? null : classification,
          observation,
          preuves: uploaded.length > 0 ? uploaded : null,
        }),
      });
      setFiles([]);
      onSaved();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div style={{ borderBottom: "1px solid #e5e7eb", padding: "1rem 0" }}>
      <p style={{ fontWeight: 600 }}>
        {criteria.libelle} <span style={{ color: "#6b7280", fontWeight: 400 }}>({criteria.ponderation} pts)</span>
      </p>

      <label style={{ marginRight: "1rem" }}>
        <input type="radio" checked={conforme} onChange={() => setConforme(true)} /> Conforme
      </label>
      <label>
        <input type="radio" checked={!conforme} onChange={() => setConforme(false)} /> Non conforme
      </label>

      {!conforme && (
        <div style={{ marginTop: "0.5rem" }}>
          <select value={classification} onChange={(e) => setClassification(e.target.value)}>
            <option value="mineure">Mineure</option>
            <option value="majeure">Majeure</option>
            <option value="critique">Critique</option>
          </select>
        </div>
      )}

      <div className="field" style={{ marginTop: "0.5rem" }}>
        <textarea
          placeholder="Observation / écart constaté"
          value={observation}
          onChange={(e) => setObservation(e.target.value)}
          rows={2}
        />
      </div>

      <input
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => setFiles(e.target.files ? Array.from(e.target.files) : [])}
      />

      {error && <p className="error">{error}</p>}

      <button className="btn-primary" style={{ marginTop: "0.5rem", fontSize: "0.85rem" }} onClick={handleSave}>
        {existing ? "Mettre à jour" : "Enregistrer"}
      </button>

      {!conforme && existing && <ActionsForFinding findingId={existing.id} />}
    </div>
  );
}

function ActionsForFinding({ findingId }: { findingId: number }) {
  const [actions, setActions] = useState<any[]>([]);
  const [description, setDescription] = useState("");
  const [responsableEmail, setResponsableEmail] = useState("");
  const [echeance, setEcheance] = useState("");
  const [error, setError] = useState("");

  function load() {
    apiFetch(`/audits/findings/${findingId}/actions`).then(setActions).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [findingId]);

  async function handleCreate() {
    setError("");
    try {
      await apiFetch(`/audits/findings/${findingId}/actions`, {
        method: "POST",
        body: JSON.stringify({ description, responsable_email: responsableEmail, echeance }),
      });
      setDescription("");
      setResponsableEmail("");
      setEcheance("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleUpdateStatus(id: number, statut: string) {
    await apiFetch(`/audits/actions/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ statut }),
    });
    load();
  }

  return (
    <div style={{ marginTop: "0.75rem", padding: "0.75rem", background: "#fef2f2", borderRadius: 6 }}>
      <strong style={{ fontSize: "0.85rem" }}>Actions correctives</strong>
      {actions.map((a) => (
        <div key={a.id} style={{ fontSize: "0.8rem", margin: "0.4rem 0" }}>
          {a.description} — {a.responsable_email} — échéance {new Date(a.echeance).toLocaleDateString()}{" "}
          <select value={a.statut} onChange={(e) => handleUpdateStatus(a.id, e.target.value)}>
            <option value="a_faire">À faire</option>
            <option value="en_cours">En cours</option>
            <option value="realisee">Réalisée</option>
          </select>
        </div>
      ))}
      <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
        <input
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={{ flex: 1, minWidth: 120, padding: "0.3rem", fontSize: "0.8rem" }}
        />
        <input
          placeholder="Responsable email"
          value={responsableEmail}
          onChange={(e) => setResponsableEmail(e.target.value)}
          style={{ flex: 1, minWidth: 120, padding: "0.3rem", fontSize: "0.8rem" }}
        />
        <input
          type="date"
          value={echeance}
          onChange={(e) => setEcheance(e.target.value)}
          style={{ padding: "0.3rem", fontSize: "0.8rem" }}
        />
        <button className="btn-primary" style={{ fontSize: "0.8rem", padding: "0.3rem 0.6rem" }} onClick={handleCreate}>
          Ajouter
        </button>
      </div>
      {error && <p className="error" style={{ fontSize: "0.8rem" }}>{error}</p>}
    </div>
  );
}