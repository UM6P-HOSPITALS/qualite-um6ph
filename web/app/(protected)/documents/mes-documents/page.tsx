"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { statutLabel, typeLabel } from "@/lib/documents";

interface DocToDo {
  id: number;
  intitule: string;
  type_document: string;
  service_nom: string;
  statut: string;
  action_requise: string;
  lien: string;
}

export default function MesDocumentsPage() {
  const [documents, setDocuments] = useState<DocToDo[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiFetch("/documents/mine")
      .then((data) => {
        setDocuments(data);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <AppHeader title="Mes documents à traiter" />
      <div style={{ maxWidth: 800, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 800, margin: "1rem auto 2rem", padding: "0 1rem" }}>
        {error && <p className="error">{error}</p>}
        {loaded && documents.length === 0 && (
          <p>Aucun document ne nécessite votre action pour le moment.</p>
        )}

        {documents.map((d) => (
          <div
            key={d.id}
            className="card"
            style={{
              margin: "1rem 0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <div>
              <strong>{d.intitule}</strong>{" "}
              <span style={{ color: "#9ca3af", fontSize: "0.8rem" }}>(n° {d.id})</span>
              <div style={{ color: "#6b7280", fontSize: "0.85rem" }}>
                {typeLabel(d.type_document)} — {d.service_nom} — {statutLabel(d.statut)}
              </div>
            </div>
            <Link href={d.lien}>
              <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                {d.action_requise}
              </button>
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}