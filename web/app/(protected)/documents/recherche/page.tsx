"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { TYPES_DOCUMENT, statutLabel, typeLabel } from "@/lib/documents";

interface SearchResult {
  id: number;
  intitule: string;
  type_document: string;
  service_nom: string;
  statut: string;
  auteur_email: string | null;
}

export default function RecherchePage() {
  const [keyword, setKeyword] = useState("");
  const [typeDocument, setTypeDocument] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [isQualite, setIsQualite] = useState(false);

  useEffect(() => {
    apiFetch("/auth/me")
      .then((me: any) => {
        setIsQualite((me.roles || []).some((r: any) => r.role === "qualite"));
      })
      .catch(() => {});
  }, []);

  async function handleSearch() {
    setError("");
    try {
      const params = new URLSearchParams();
      if (keyword) params.append("keyword", keyword);
      if (typeDocument) params.append("type_document", typeDocument);

      const data = await apiFetch(`/documents/search?${params.toString()}`);
      setResults(data);
      setSearched(true);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Recherche documentaire" />
      <div style={{ maxWidth: 800, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 800, margin: "1rem auto 2rem", padding: "0 1rem" }}>
        <div className="card">
          <h2>Rechercher un document</h2>

          <div className="field">
            <label>Mot-clé (intitulé)</label>
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          </div>

          <div className="field">
            <label>Type de document</label>
            <select value={typeDocument} onChange={(e) => setTypeDocument(e.target.value)}>
              <option value="">-- Tous --</option>
              {TYPES_DOCUMENT.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <button className="btn-primary" onClick={handleSearch}>
            Rechercher
          </button>

          {error && <p className="error">{error}</p>}
        </div>

        {searched && results.length === 0 && (
          <p style={{ marginTop: "1.5rem" }}>Aucun document trouvé.</p>
        )}

        {results.map((r) => (
          <div key={r.id} className="card" style={{ margin: "1rem auto" }}>
            <h3>
              {r.intitule}{" "}
              <span style={{ color: "#9ca3af", fontSize: "0.8rem", fontWeight: 400 }}>(n° {r.id})</span>
            </h3>
            <p style={{ color: "#6b7280" }}>
              {typeLabel(r.type_document)} — {r.service_nom} — {statutLabel(r.statut)}
              {r.auteur_email && ` — rédigé par ${r.auteur_email}`}
            </p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Link href={`/documents/${r.id}/lire`}>
                <button className="btn-primary">Consulter</button>
              </Link>
              {isQualite && (
                <Link href={`/documents/${r.id}/verification`}>
                  <button className="btn-primary" style={{ background: "#6b7280" }}>
                    Gérer le document
                  </button>
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}