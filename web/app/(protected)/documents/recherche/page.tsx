"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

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
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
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
              <option value="procedure">Procédure</option>
              <option value="protocole">Protocole</option>
              <option value="enregistrement">Enregistrement</option>
              <option value="formulaire">Formulaire</option>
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
            <h3>{r.intitule}</h3>
            <p style={{ color: "#6b7280" }}>
              {r.type_document} — {r.service_nom} — {r.statut}
              {r.auteur_email && ` — rédigé par ${r.auteur_email}`}
            </p>
            <Link href={`/documents/${r.id}/lire`}>
              <button className="btn-primary">Consulter</button>
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}