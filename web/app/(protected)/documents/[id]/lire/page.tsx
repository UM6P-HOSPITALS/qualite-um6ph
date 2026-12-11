"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import DocumentSheet from "@/components/documents/DocumentSheet";
import { statutLabel, typeLabel, type DocumentDetail } from "@/lib/documents";

export default function LirePage() {
  const params = useParams();
  const documentId = params.id as string;
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState("");
  const [marked, setMarked] = useState(false);

  useEffect(() => {
    apiFetch(`/documents/${documentId}`)
      .then((doc: DocumentDetail) => {
        setDocument(doc);
        if (doc.statut === "diffuse") {
          apiFetch(`/documents/${documentId}/mark-read`, { method: "POST" })
            .then(() => setMarked(true))
            .catch(() => {});
        }
      })
      .catch((err) => setError(err.message));
  }, [documentId]);

  if (error) return <div className="error" style={{ padding: "2rem" }}>{error}</div>;
  if (!document) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  return (
    <>
      <AppHeader title="Lecture" />
      <div style={{ maxWidth: 900, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div className="card" style={{ maxWidth: 900 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.75rem" }}>
          <div>
            <h2 style={{ margin: 0 }}>{document.intitule}</h2>
            <p style={{ color: "#6b7280" }}>
              {typeLabel(document.type_document)} — {document.service_nom} — Statut : {statutLabel(document.statut)}
            </p>
          </div>
          {document.is_qualite && document.statut !== "diffuse" && (
            <Link href={`/documents/${documentId}/verification`}>
              <button className="btn-primary" style={{ background: "#6b7280", fontSize: "0.85rem" }}>
                Gérer le document
              </button>
            </Link>
          )}
        </div>

        <DocumentSheet
          id={document.id}
          type={document.type_document}
          intitule={document.intitule}
          contenu={document.contenu}
          associes={document.documents_associes}
        />

        {marked && <p className="success">Lecture enregistrée.</p>}
      </div>
    </>
  );
}
