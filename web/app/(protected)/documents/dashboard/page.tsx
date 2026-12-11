"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FilePen,
  FileCheck2,
  FileSearch,
  Inbox,
  Lock,
  Stamp,
  type LucideIcon,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface ProcedureARevisier {
  id: number;
  intitule: string;
  service_nom: string;
  date_diffusion: string | null;
  date_echeance: string;
}

interface DashboardStats {
  procedures_en_redaction: number;
  docs_en_verification: number;
  docs_en_validation: number;
  procedures_diffusees: number;
  demandes_en_attente: number;
  taux_lecture_moyen: number;
  procedures_a_reviser: ProcedureARevisier[];
}

const BRAND_GREEN = "#00543f";
const WARNING = "#b45309";
const CRITICAL = "#c0392b";
const TRACK = "#e5e7eb";
const INK = "#1a1a1a";
const MUTED = "#6b7280";

// Seuils de pilotage : un taux de lecture trop bas signale un risque qualité.
function severity(pct: number): { color: string; Icon: LucideIcon; label: string } {
  if (pct >= 0.8) return { color: BRAND_GREEN, Icon: CheckCircle2, label: "Bon niveau" };
  if (pct >= 0.5) return { color: WARNING, Icon: AlertTriangle, label: "À surveiller" };
  return { color: CRITICAL, Icon: AlertCircle, label: "Insuffisant" };
}

function StatTile({ label, value, icon: Icon }: { label: string; value: number; icon: LucideIcon }) {
  return (
    <div className="card" style={{ margin: 0, borderTop: `4px solid ${BRAND_GREEN}` }}>
      <Icon size={26} color={BRAND_GREEN} />
      <p style={{ fontSize: "2rem", fontWeight: 700, margin: "0.75rem 0 0.25rem", color: INK }}>{value}</p>
      <p style={{ color: MUTED, fontSize: "0.9rem" }}>{label}</p>
    </div>
  );
}

function Meter({ label, pct }: { label: string; pct: number }) {
  const { color, Icon, label: statusLabel } = severity(pct);
  const percent = Math.round(pct * 100);

  return (
    <div className="card" style={{ margin: 0, borderTop: `4px solid ${color}` }}>
      <p style={{ color: MUTED, fontSize: "0.9rem", margin: "0 0 0.75rem" }}>{label}</p>
      <p style={{ fontSize: "2rem", fontWeight: 700, margin: "0 0 0.75rem", color: INK }}>{percent}%</p>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        style={{ height: 10, borderRadius: 999, background: TRACK, overflow: "hidden" }}
      >
        <div style={{ height: "100%", width: `${percent}%`, background: color, borderRadius: 999 }} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginTop: "0.65rem", color }}>
        <Icon size={15} />
        <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>{statusLabel}</span>
      </div>
    </div>
  );
}

export default function DocumentsDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    apiFetch("/documents/dashboard")
      .then(setStats)
      .catch((err: Error) => setError(err));
  }, []);

  const isForbidden = error instanceof ApiError && error.status === 403;

  return (
    <>
      <AppHeader title="Statistiques" />
      <div style={{ maxWidth: 1000, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 1000, margin: "2rem auto", padding: "0 1rem" }}>
        <h1 className="page-title" style={{ marginBottom: "0.5rem" }}>
          Tableau de bord documentaire
        </h1>
        <p style={{ color: MUTED, marginBottom: "2rem" }}>Vue d'ensemble de l'état de la gestion documentaire.</p>

        {isForbidden && (
          <div className="card" style={{ textAlign: "center", padding: "3rem 2rem" }}>
            <Lock size={32} color="#9ca3af" />
            <h2 style={{ margin: "1rem 0 0.5rem", color: "#374151" }}>Accès réservé</h2>
            <p style={{ color: MUTED }}>Ce tableau de bord est réservé au service Qualité.</p>
          </div>
        )}

        {error && !isForbidden && <p className="error">{error.message}</p>}
        {!stats && !error && <p style={{ color: MUTED }}>Chargement…</p>}

        {stats && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "1.25rem",
              }}
            >
              <StatTile label="Procédures en cours de rédaction" value={stats.procedures_en_redaction} icon={FilePen} />
              <StatTile label="Documents en cours de vérification" value={stats.docs_en_verification} icon={FileSearch} />
              <StatTile label="Documents en cours d'approbation" value={stats.docs_en_validation} icon={Stamp} />
              <StatTile label="Procédures diffusées" value={stats.procedures_diffusees} icon={FileCheck2} />
              <StatTile
                label="Demandes de création / modification en attente"
                value={stats.demandes_en_attente}
                icon={Inbox}
              />
              <Meter label="Taux de lecture moyen" pct={stats.taux_lecture_moyen} />
            </div>

            <div className="card" style={{ margin: "2rem 0 0" }}>
              <h3 style={{ marginTop: 0 }}>Procédures à réviser dans les 2 prochains mois</h3>
              {stats.procedures_a_reviser.length === 0 ? (
                <p style={{ color: MUTED }}>Aucune procédure à réviser prochainement.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: MUTED }}>
                        <th style={{ padding: "0.5rem" }}>Procédure</th>
                        <th style={{ padding: "0.5rem" }}>Service</th>
                        <th style={{ padding: "0.5rem" }}>Diffusée le</th>
                        <th style={{ padding: "0.5rem" }}>Échéance de révision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.procedures_a_reviser.map((p) => {
                        const depassee = new Date(p.date_echeance) < new Date();
                        return (
                          <tr key={p.id} style={{ borderTop: `1px solid ${TRACK}` }}>
                            <td style={{ padding: "0.5rem" }}>
                              <Link href={`/documents/${p.id}/lire`} style={{ color: BRAND_GREEN }}>
                                {p.intitule}
                              </Link>
                            </td>
                            <td style={{ padding: "0.5rem" }}>{p.service_nom}</td>
                            <td style={{ padding: "0.5rem" }}>
                              {p.date_diffusion ? new Date(p.date_diffusion).toLocaleDateString() : "—"}
                            </td>
                            <td style={{ padding: "0.5rem", color: depassee ? CRITICAL : INK, fontWeight: 600 }}>
                              {new Date(p.date_echeance).toLocaleDateString()}
                              {depassee && " (dépassée)"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
