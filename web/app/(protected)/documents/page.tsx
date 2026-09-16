"use client";

import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

const ACTIONS = [
  { href: "/documents/nouvelle-demande", label: "Nouvelle demande de document" },
  { href: "/documents/examen", label: "Examiner les demandes" },
  { href: "/documents/recherche", label: "Rechercher un document" },
  { href: "/documents/applicables", label: "Documents applicables à mon service" },
];

export default function DocumentsHubPage() {
  return (
    <>
      <AppHeader title="Gestion documentaire" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div style={{ maxWidth: 700, margin: "3rem auto", padding: "0 1rem" }}>
        <h1 className="page-title" style={{ color: "#00543f" }}>Gestion documentaire</h1>
        <p style={{ color: "#6b7280", marginBottom: "2rem" }}>
          Choisissez une action.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {ACTIONS.map((a) => (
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
                <span style={{ color: "#00543f" }}>→</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}