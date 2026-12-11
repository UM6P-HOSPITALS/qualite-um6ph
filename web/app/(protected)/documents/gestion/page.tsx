"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { typeLabel } from "@/lib/documents";

interface DocResult {
  id: number;
  intitule: string;
  type_document: string;
  service_nom: string;
  statut: string;
  auteur_email: string | null;
}

const GROUPES = [
  {
    statut: "en_revue_qualite",
    titre: "À vérifier par le service Qualité",
    aide: "Soumis par le rédacteur : renvoyer pour modification ou soumettre aux vérificateurs.",
    bouton: "Vérifier",
  },
  {
    statut: "en_cours_verification",
    titre: "En cours de vérification",
    aide: "Chez le(s) vérificateur(s). Vous pouvez commenter ou bloquer à tout moment.",
    bouton: "Voir",
  },
  {
    statut: "verification_validee",
    titre: "Validés par les vérificateurs",
    aide: "En attente de la soumission pour signature par le rédacteur.",
    bouton: "Voir",
  },
  {
    statut: "en_signature",
    titre: "En cours de signature",
    aide: "Document figé : signature du/des rédacteur(s) puis du/des vérificateur(s).",
    bouton: "Voir",
  },
  {
    statut: "verifie",
    titre: "À soumettre pour approbation",
    aide: "Signés par le(s) rédacteur(s) et le(s) vérificateur(s).",
    bouton: "Soumettre pour approbation",
  },
  {
    statut: "en_attente_validation",
    titre: "En attente d'approbation",
    aide: "Aucune action requise de votre part pour l'instant.",
    bouton: "Voir",
  },
  {
    statut: "valide",
    titre: "Approuvés, prêts à être diffusés",
    aide: "Tous les approbateurs ont approuvé. Choisissez les services destinataires puis publiez.",
    bouton: "Diffuser",
  },
];

export default function GestionDocumentsPage() {
  const [documents, setDocuments] = useState<DocResult[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiFetch("/documents/search")
      .then((data: DocResult[]) => {
        setDocuments(data);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <AppHeader title="Documents à traiter" />
      <div style={{ maxWidth: 800, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 800, margin: "1rem auto 2rem", padding: "0 1rem" }}>
        {error && <p className="error">{error}</p>}

        {GROUPES.map((g) => {
          const docs = documents.filter((d) => d.statut === g.statut);
          return (
            <div key={g.statut} style={{ marginBottom: "2rem" }}>
              <h3 style={{ marginBottom: "0.2rem" }}>{g.titre}</h3>
              <p style={{ color: "#6b7280", fontSize: "0.85rem", marginTop: 0 }}>{g.aide}</p>

              {loaded && docs.length === 0 && (
                <p style={{ color: "#9ca3af", fontSize: "0.9rem" }}>Aucun document.</p>
              )}

              {docs.map((d) => (
                <div
                  key={d.id}
                  className="card"
                  style={{
                    margin: "0.75rem 0",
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
                      {typeLabel(d.type_document)} — {d.service_nom}
                    </div>
                  </div>
                  <Link href={`/documents/${d.id}/verification`}>
                    <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                      {g.bouton}
                    </button>
                  </Link>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}