"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { apiDownload, apiFetch } from "@/lib/api";
import RichEditor from "@/components/documents/RichEditor";
import {
  formatDate,
  TYPES_ENTETE_TABLEAU,
  type DocumentAssocie,
  type Fiche,
  type FicheIntervenant,
} from "@/lib/documents";

// Rendu d'un document selon les modèles Word UM6P Hospitals fournis par le
// service Qualité. Les données d'en-tête et les tableaux viennent du serveur
// (même source que l'export Word).

export function useFiche(documentId: number | string, refreshKey?: unknown): Fiche | null {
  const [fiche, setFiche] = useState<Fiche | null>(null);
  useEffect(() => {
    apiFetch(`/documents/${documentId}/fiche`)
      .then(setFiche)
      .catch(() => setFiche(null));
  }, [documentId, refreshKey]);
  return fiche;
}

const LOGO = "/images/UM6P_HOS_LOGO_GREEN.png";

export function DocumentHeader({
  type,
  titre,
  code,
  version,
  dmj,
}: {
  type: string;
  titre: string;
  code: string;
  version: string;
  dmj?: string | null;
}) {
  if (!TYPES_ENTETE_TABLEAU.includes(type)) {
    // Modèle « autres documents » : logo à gauche, « Version : Code » à droite,
    // titre centré sous l'en-tête.
    return (
      <div style={{ background: "white", padding: "0.75rem 0.5rem", marginBottom: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
          <img src={LOGO} alt="UM6P Hospitals" style={{ maxHeight: 40 }} />
          <span style={{ fontSize: "0.8rem", textAlign: "right" }}>
            Version : {version} &nbsp; Code : {code}
          </span>
        </div>
        <p style={{ textAlign: "center", fontSize: "1.05rem", margin: "1rem 0 0" }}>{titre}</p>
      </div>
    );
  }

  const cell: React.CSSProperties = {
    border: "1px solid #1a1a1a",
    padding: "0.25rem 0.5rem",
    fontSize: "0.75rem",
  };
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "1rem", background: "white" }}>
      <tbody>
        <tr>
          <td rowSpan={3} style={{ ...cell, width: "22%", textAlign: "center" }}>
            <img src={LOGO} alt="UM6P Hospitals" style={{ maxWidth: "100%", maxHeight: 56 }} />
          </td>
          <td rowSpan={3} style={{ ...cell, textAlign: "center", fontSize: "1rem" }}>
            {titre}
          </td>
          <td style={{ ...cell, width: "24%" }}>Code : {code}</td>
        </tr>
        <tr>
          <td style={cell}>Version : {version}</td>
        </tr>
        <tr>
          <td style={cell}>DMJ : {formatDate(dmj)}</td>
        </tr>
      </tbody>
    </table>
  );
}

export function DownloadWordButton({
  documentId,
  associe,
  filename,
}: {
  documentId: number;
  associe?: number;
  filename: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = associe ? `?associe=${associe}` : "";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
      <button
        type="button"
        className="btn-primary"
        style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem" }}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await apiDownload(`/documents/${documentId}/export-word${query}`, `${filename}.docx`);
          } catch (err: any) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Download size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
        {busy ? "Génération..." : "Télécharger (Word)"}
      </button>
      {error && <span className="error" style={{ fontSize: "0.8rem" }}>{error}</span>}
    </span>
  );
}

const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  background: "white",
  fontSize: "0.85rem",
  margin: "0.5rem 0 1.25rem",
};
const th: React.CSSProperties = { border: "1px solid #1a1a1a", padding: "0.35rem 0.5rem", textAlign: "center" };
const td: React.CSSProperties = { border: "1px solid #1a1a1a", padding: "0.35rem 0.5rem", textAlign: "center" };
const sectionTitle: React.CSSProperties = { color: "#00543f", fontWeight: 500, margin: "1rem 0 0.25rem" };

function Lignes({ items }: { items: string[] }) {
  return (
    <>
      {items.map((t, i) => (
        <div key={i}>{t || " "}</div>
      ))}
    </>
  );
}

// Tableaux 1) Historique et 2) Validation du modèle procédure
export function ProcedureTablesHaut({ fiche }: { fiche: Fiche }) {
  const colonnes: FicheIntervenant[][] = [
    fiche.validation.redacteur,
    fiche.validation.verificateur,
    fiche.validation.approbateur,
  ];
  const lignes: [string, (i: FicheIntervenant) => string][] = [
    ["Nom", (i) => i.nom],
    ["Fonction", (i) => i.fonction],
    ["Date", (i) => formatDate(i.date)],
    ["Visa", (i) => (i.signe ? "Signé électroniquement" : "")],
  ];
  return (
    <div>
      <h4 style={sectionTitle}>1) Historique des modifications</h4>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th}>Date</th>
            <th style={th}>Motif</th>
            <th style={th}>Version</th>
          </tr>
        </thead>
        <tbody>
          {fiche.historique.map((h, i) => (
            <tr key={i}>
              <td style={td}>{formatDate(h.date)}</td>
              <td style={td}>{h.motif}</td>
              <td style={td}>{h.version}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4 style={sectionTitle}>2) Validation</h4>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th}></th>
            <th style={th}>Rédacteur</th>
            <th style={th}>Vérificateur</th>
            <th style={th}>Approbateur</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map(([label, valeur]) => (
            <tr key={label}>
              <th style={th}>{label}</th>
              {colonnes.map((col, c) => (
                <td key={c} style={{ ...td, fontStyle: label === "Visa" ? "italic" : undefined }}>
                  <Lignes items={col.map(valeur)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Tableau 8) Documents associés du modèle procédure
export function ProcedureTableAssocies({ fiche }: { fiche: Fiche }) {
  return (
    <div>
      <h4 style={sectionTitle}>8) Documents associés</h4>
      <table style={tableStyle}>
        <thead>
          <tr style={{ background: "#e5e7eb" }}>
            <th style={th}>Document</th>
            <th style={{ ...th, width: "28%" }}>Code</th>
          </tr>
        </thead>
        <tbody>
          {fiche.associes.length === 0 ? (
            <tr>
              <td style={{ ...td, color: "#9ca3af" }} colSpan={2}>
                Aucun document associé
              </td>
            </tr>
          ) : (
            fiche.associes.map((a, i) => (
              <tr key={i}>
                <td style={{ ...td, textAlign: "left" }}>{a.titre}</td>
                <td style={td}>{a.code}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const contentBoxStyle: React.CSSProperties = {
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: 8,
  padding: "1rem 1.25rem",
  whiteSpace: "pre-wrap",
  fontSize: "0.95rem",
  lineHeight: 1.6,
  overflowX: "auto",
};

export default function DocumentSheet({
  id,
  type,
  intitule,
  contenu,
  associes,
  refreshKey,
  edition,
}: {
  id: number;
  type: string;
  intitule: string;
  contenu: string | null;
  associes?: DocumentAssocie[];
  // Change quand les signatures / validations changent, pour recharger les tableaux
  refreshKey?: unknown;
  // Édition en ligne : le contenu devient modifiable dans la mise en page
  edition?: { valeur: string; onChange: (valeur: string) => void };
}) {
  const fiche = useFiche(id, refreshKey);
  const titre = fiche?.titre ?? intitule;

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem" }}>
        {fiche && <DownloadWordButton documentId={id} filename={`${fiche.code} - ${titre}`} />}
      </div>

      <DocumentHeader
        type={type}
        titre={titre}
        code={fiche?.code ?? ""}
        version={fiche?.version ?? ""}
        dmj={fiche?.dmj}
      />

      {type === "procedure" && fiche && <ProcedureTablesHaut fiche={fiche} />}

      {edition ? (
        <RichEditor value={edition.valeur} onChange={edition.onChange} />
      ) : contenu ? (
        <RichEditor value={contenu} editable={false} />
      ) : (
        <div style={contentBoxStyle}>(aucun contenu)</div>
      )}

      {type === "procedure" && fiche && (
        <div style={{ marginTop: "1rem" }}>
          <ProcedureTableAssocies fiche={fiche} />
        </div>
      )}

      {associes && associes.length > 0 && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>Contenu des documents associés</h3>
          {associes.map((a, i) => {
            const info = fiche?.associes[i];
            return (
              <details key={i} style={{ marginTop: "0.75rem" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  {info ? `${info.code} — ${info.titre}` : a.intitule}
                </summary>
                <div style={{ marginTop: "0.5rem" }}>
                  {info && (
                    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem" }}>
                      <DownloadWordButton
                        documentId={id}
                        associe={i + 1}
                        filename={`${info.code} - ${info.titre}`}
                      />
                    </div>
                  )}
                  <DocumentHeader
                    type={a.type_document}
                    titre={info?.titre ?? a.intitule}
                    code={info?.code ?? ""}
                    version={fiche?.version ?? ""}
                    dmj={fiche?.dmj}
                  />
                  {a.contenu ? (
                    <RichEditor value={a.contenu} editable={false} />
                  ) : (
                    <div style={contentBoxStyle}>(aucun contenu)</div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
