"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { Comment } from "@/lib/documents";

// Fil de commentaires / remarques d'un document. `canComment` masque la
// zone de saisie pour les lecteurs simples.
export default function CommentsBlock({
  documentId,
  comments,
  canComment,
  onAdded,
  aide,
}: {
  documentId: string | number;
  comments: Comment[];
  canComment: boolean;
  onAdded: () => void;
  aide?: string;
}) {
  const [texte, setTexte] = useState("");
  const [error, setError] = useState("");

  async function add() {
    setError("");
    try {
      await apiFetch(`/documents/${documentId}/comments`, {
        method: "POST",
        body: JSON.stringify({ contenu: texte }),
      });
      setTexte("");
      onAdded();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <h3>Commentaires</h3>
      {comments.length === 0 && <p style={{ color: "#9ca3af", fontSize: "0.9rem" }}>Aucun commentaire.</p>}
      {comments.map((c) => (
        <div key={c.id} style={{ marginBottom: "0.75rem", fontSize: "0.9rem" }}>
          <strong>{c.user_email}</strong> —{" "}
          <span style={{ color: "#9ca3af" }}>{new Date(c.date).toLocaleString()}</span>
          <p style={{ margin: "0.25rem 0", whiteSpace: "pre-wrap" }}>{c.contenu}</p>
        </div>
      ))}

      {canComment && (
        <>
          <div className="field">
            <label>Ajouter un commentaire</label>
            <textarea value={texte} onChange={(e) => setTexte(e.target.value)} rows={3} />
            {aide && <p style={{ fontSize: "0.8rem", color: "#6b7280", margin: "0.3rem 0 0" }}>{aide}</p>}
          </div>
          {error && <p className="error">{error}</p>}
          <button className="btn-primary" onClick={add} disabled={!texte.trim()}>
            Commenter
          </button>
        </>
      )}
    </div>
  );
}
