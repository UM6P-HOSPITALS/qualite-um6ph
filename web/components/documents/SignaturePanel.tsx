"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { Signature } from "@/lib/documents";

// Panneau de signature électronique : nom saisi, certification, mot de passe.
export default function SignaturePanel({
  titre,
  certificationTexte,
  boutonLabel,
  onConfirm,
  onCancel,
}: {
  titre: string;
  certificationTexte: string;
  boutonLabel: string;
  onConfirm: (data: { nom_signature: string; password: string; certification: boolean }) => Promise<void>;
  onCancel: () => void;
}) {
  const [nom, setNom] = useState("");
  const [password, setPassword] = useState("");
  const [certification, setCertification] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await onConfirm({ nom_signature: nom, password, certification });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginTop: "1rem", maxWidth: 500 }}>
      <h3>{titre}</h3>

      <div className="field">
        <label>Tapez votre nom complet</label>
        <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Prénom Nom" />
      </div>

      <div className="signature-preview">{nom || "Votre signature apparaîtra ici"}</div>

      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", margin: "1rem 0" }}>
        <input
          type="checkbox"
          checked={certification}
          onChange={(e) => setCertification(e.target.checked)}
          style={{ marginTop: "0.2rem" }}
        />
        <span style={{ fontSize: "0.9rem" }}>{certificationTexte}</span>
      </label>

      <div className="field">
        <label>Confirmez votre mot de passe</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>

      <div style={{ display: "flex", gap: "0.75rem" }}>
        <button
          className="btn-primary"
          onClick={submit}
          disabled={busy || !nom.trim() || !certification || !password}
        >
          {boutonLabel}
        </button>
        <button className="btn-primary" style={{ background: "#9ca3af" }} onClick={onCancel}>
          Annuler
        </button>
      </div>
    </div>
  );
}

export function SignatureList({ titre, items }: { titre: string; items: (Signature & { role?: string })[] }) {
  if (items.length === 0) return null;
  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <h3>{titre}</h3>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.75rem" }}>
        {items.map((s) => (
          <div
            key={s.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "rgba(57, 181, 74, 0.08)",
              border: "1px solid rgba(57, 181, 74, 0.3)",
              borderRadius: 8,
              padding: "0.6rem 1rem",
            }}
          >
            <CheckCircle2 size={20} color="#00543f" />
            <div>
              <div className="signature-badge-name">{s.nom_signature}</div>
              <div style={{ fontSize: "0.7rem", color: "#9ca3af" }}>
                {s.user_email} — {s.role_signataire} — {new Date(s.date).toLocaleString()}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
