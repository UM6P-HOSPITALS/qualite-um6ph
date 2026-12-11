"use client";

import { useState } from "react";
import { Lock, Unlock } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { DocumentDetail } from "@/lib/documents";

// Bandeau de blocage Qualité : affiché quand un document est bloqué, avec
// « Lever le blocage » pour Qualité. Le blocage n'est plus proposé : Qualité
// et les vérificateurs modifient directement le document en ligne.
export default function QualiteBlockBanner({
  document,
  onChange,
}: {
  document: DocumentDetail;
  onChange: () => void;
}) {
  const [error, setError] = useState("");

  async function unblock() {
    setError("");
    try {
      await apiFetch(`/documents/${document.id}/unblock`, { method: "PATCH" });
      onChange();
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (!document.bloque) return null;

  return (
    <div style={{ marginBottom: "1.25rem" }}>
      <div
        style={{
          background: "#fef2f2",
          border: "1px solid #fecaca",
          color: "#991b1b",
          borderRadius: 8,
          padding: "0.75rem 1rem",
          display: "flex",
          gap: "0.6rem",
          alignItems: "flex-start",
        }}
      >
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1 }}>
          <strong>Bloqué par le service Qualité</strong> — le passage à l'étape suivante est suspendu jusqu'à
          application des remarques.
          {document.motif_blocage && (
            <div style={{ marginTop: "0.3rem", whiteSpace: "pre-wrap" }}>{document.motif_blocage}</div>
          )}
        </div>
        {document.is_qualite && (
          <button className="btn-primary" style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem" }} onClick={unblock}>
            <Unlock size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            Lever le blocage
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
