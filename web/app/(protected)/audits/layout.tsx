"use client";

import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { useIsQualite } from "@/lib/useIsQualite";

// Module Audits & inspections : réservé au service Qualité (le serveur
// refuse aussi l'accès aux autres comptes).
export default function AuditsLayout({ children }: { children: React.ReactNode }) {
  const isQualite = useIsQualite();

  if (isQualite === null) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  if (!isQualite) {
    return (
      <>
        <AppHeader title="Audits & inspections" />
        <div className="card" style={{ maxWidth: 600, textAlign: "center" }}>
          <h2 style={{ color: "#374151" }}>Accès réservé</h2>
          <p style={{ color: "#6b7280" }}>Le module Audits & inspections est réservé au service Qualité.</p>
          <Link href="/dashboard">
            <button className="btn-primary">Retour à l'accueil</button>
          </Link>
        </div>
      </>
    );
  }

  return <>{children}</>;
}
