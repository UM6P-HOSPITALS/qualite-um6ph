"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

// Ordre des rubriques : recherche et documents applicables en priorité.
const ACTIONS = [
  { href: "/documents/recherche", label: "Rechercher un document" },
  { href: "/documents/applicables", label: "Documents applicables à mon service" },
  { href: "/documents/nouvelle-demande", label: "Nouvelle demande de document" },
  { href: "/documents/examen", label: "Examiner les demandes" },
];

const ACTION_STATS = { href: "/documents/dashboard", label: "Statistiques documentaires" };

const ACTION_QUALITE = {
  href: "/documents/gestion",
  label: "Documents à traiter (vérification, approbation, diffusion)",
};

const ACTION_AUTRES = {
  href: "/documents/mes-documents",
  label: "Mes documents à traiter",
};

export default function DocumentsHubPage() {
  const [isQualite, setIsQualite] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});

  function setBadge(href: string, n: number) {
    setBadges((prev) => ({ ...prev, [href]: n }));
  }

  useEffect(() => {
    apiFetch("/documents/requests/pending")
      .then((r: any[]) => setBadge("/documents/examen", r.length))
      .catch(() => {});

    apiFetch("/auth/me")
      .then((me: any) => {
        const q = (me.roles || []).some((r: any) => r.role === "qualite");
        setIsQualite(q);
        if (q) {
          apiFetch("/documents/search")
            .then((docs: any[]) =>
              setBadge(
                "/documents/gestion",
                docs.filter((d) => ["en_revue_qualite", "verifie", "valide"].includes(d.statut)).length
              )
            )
            .catch(() => {});
        }
      })
      .catch(() => {});

    apiFetch("/documents/mine")
      .then((docs: any[]) => setBadge("/documents/mes-documents", docs.length))
      .catch(() => {});
  }, []);

  // Statistiques : accès limité au service Qualité
  const actions = isQualite
    ? [...ACTIONS, ACTION_STATS, ACTION_QUALITE, ACTION_AUTRES]
    : [...ACTIONS, ACTION_AUTRES];

  return (
    <>
      <AppHeader title="Gestion documentaire" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 700, margin: "1rem auto 3rem", padding: "0 1rem" }}>
        <h1 className="page-title" style={{ color: "#00543f" }}>Gestion documentaire</h1>
        <p style={{ color: "#6b7280", marginBottom: "2rem" }}>Choisissez une action.</p>

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {actions.map((a) => (
            <Link key={a.href} href={a.href} style={{ textDecoration: "none" }}>
              <div
                className="card"
                style={{
                  margin: 0,
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontWeight: 600 }}>{a.label}</span>
                <span style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                  {badges[a.href] > 0 && (
                    <span
                      style={{
                        background: "#c0392b",
                        color: "white",
                        borderRadius: 999,
                        padding: "0.1rem 0.6rem",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                      }}
                    >
                      {badges[a.href]}
                    </span>
                  )}
                  <span style={{ color: "#00543f" }}>→</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}