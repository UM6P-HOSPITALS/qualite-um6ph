"use client";

import Link from "next/link";
import { FileText, AlertTriangle, ClipboardCheck, BarChart3 } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { useIsQualite } from "@/lib/useIsQualite";

export default function DashboardPage() {
  // Qualité : les 3 modules. Responsables et personnel : gestion documentaire
  // et événements indésirables uniquement.
  const isQualite = useIsQualite();

  return (
    <>
      <AppHeader title="Accueil" />
      <div style={{ maxWidth: 1000, margin: "3rem auto", padding: "0 1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 className="page-title" style={{ marginBottom: "0.5rem", color: "#00543f" }}>
              Bienvenue sur QUALITE-UM6PH
            </h1>
            <p style={{ color: "#6b7280", marginBottom: "2rem" }}>
              Choisissez un module pour commencer.
            </p>
          </div>

          {isQualite && (
            <Link href="/documents/dashboard" style={{ textDecoration: "none" }}>
              <button
                className="btn-primary"
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <BarChart3 size={18} />
                Statistiques
              </button>
            </Link>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "1.5rem",
            alignItems: "stretch",
          }}
        >
          <Link href="/documents" style={{ textDecoration: "none" }}>
            <div
              className="card"
              style={{
                margin: 0,
                cursor: "pointer",
                borderTop: "4px solid #00543f",
                transition: "transform 0.15s",
                display: "flex",
                flexDirection: "column",
                height: "100%",
              }}
            >
              <FileText size={32} color="#00543f" />
              <h2 style={{ margin: "1rem 0 0.5rem", color: "#00543f" }}>Gestion documentaire</h2>
              <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>
                Demandes, rédaction, vérification, validation et diffusion des documents qualité.
              </p>
            </div>
          </Link>

          <Link href="/evenements" style={{ textDecoration: "none" }}>
            <div
              className="card"
              style={{
                margin: 0,
                cursor: "pointer",
                borderTop: "4px solid #00543f",
                display: "flex",
                flexDirection: "column",
                height: "100%",
              }}
            >
              <AlertTriangle size={32} color="#00543f" />
              <h2 style={{ margin: "1rem 0 0.5rem", color: "#00543f" }}>Événements indésirables</h2>
              <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>
                Déclaration, analyse et suivi des événements indésirables.
              </p>
            </div>
          </Link>

          {isQualite && (
          <Link href="/audits" style={{ textDecoration: "none" }}>
            <div
              className="card"
              style={{
                margin: 0,
                cursor: "pointer",
                borderTop: "4px solid #00543f",
                display: "flex",
                flexDirection: "column",
                height: "100%",
              }}
            >
              <ClipboardCheck size={32} color="#00543f" />
              <h2 style={{ margin: "1rem 0 0.5rem", color: "#00543f" }}>Audits & inspections</h2>
              <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>
                Planification, réalisation et suivi des audits qualité.
              </p>
            </div>
          </Link>
          )}
        </div>
      </div>
    </>
  );
}