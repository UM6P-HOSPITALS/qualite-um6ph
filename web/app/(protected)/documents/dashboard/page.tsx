"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Lock,
  type LucideIcon,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface DashboardStats {
  docs_en_attente_validation: number;
  docs_a_reviser_bientot: number;
  docs_a_reviser_flagues: number;
  taux_lecture_moyen: number;
  score_moyen_evaluations: number;
}

const BRAND_GREEN = "#00543f";
const WARNING = "#b45309";
const CRITICAL = "#c0392b";
const TRACK = "#e5e7eb";
const INK = "#1a1a1a";
const MUTED = "#6b7280";

// Seuils de pilotage : un taux de lecture ou un score d'évaluation trop bas
// signale un risque qualité à traiter en priorité.
function severity(pct: number): { color: string; Icon: LucideIcon; label: string } {
  if (pct >= 0.8) return { color: BRAND_GREEN, Icon: CheckCircle2, label: "Bon niveau" };
  if (pct >= 0.5) return { color: WARNING, Icon: AlertTriangle, label: "À surveiller" };
  return { color: CRITICAL, Icon: AlertCircle, label: "Insuffisant" };
}

function StatTile({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  color: string;
}) {
  return (
    <div className="card" style={{ margin: 0, borderTop: `4px solid ${color}` }}>
      <Icon size={28} color={color} />
      <p style={{ fontSize: "2rem", fontWeight: 700, margin: "0.75rem 0 0.25rem", color: INK }}>
        {value}
      </p>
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
      <p style={{ fontSize: "2rem", fontWeight: 700, margin: "0 0 0.75rem", color: INK }}>
        {percent}%
      </p>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        style={{ height: 10, borderRadius: 999, background: TRACK, overflow: "hidden" }}
      >
        <div
          style={{
            height: "100%",
            width: `${percent}%`,
            background: color,
            borderRadius: 999,
            transition: "width 0.4s ease",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.4rem",
          marginTop: "0.65rem",
          color,
        }}
      >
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
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div style={{ maxWidth: 1000, margin: "3rem auto", padding: "0 1rem" }}>
        <h1 className="page-title" style={{ marginBottom: "0.5rem" }}>
          Tableau de bord documentaire
        </h1>
        <p style={{ color: MUTED, marginBottom: "2rem" }}>
          Vue d'ensemble de l'état de la gestion documentaire.
        </p>

        {isForbidden && (
          <div className="card" style={{ textAlign: "center", padding: "3rem 2rem" }}>
            <Lock size={32} color="#9ca3af" />
            <h2 style={{ margin: "1rem 0 0.5rem", color: "#374151" }}>Accès réservé</h2>
            <p style={{ color: MUTED }}>
              Ce tableau de bord est réservé au service Qualité.
            </p>
          </div>
        )}

        {error && !isForbidden && <p className="error">{error.message}</p>}

        {!stats && !error && <p style={{ color: MUTED }}>Chargement…</p>}

        {stats && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "1.5rem",
            }}
          >
            <StatTile
              label="Documents en attente de validation"
              value={stats.docs_en_attente_validation}
              icon={CalendarClock}
              color={BRAND_GREEN}
            />
            <StatTile
              label="Documents à réviser bientôt"
              value={stats.docs_a_reviser_bientot}
              icon={AlertTriangle}
              color={WARNING}
            />
            <StatTile
              label="Documents flagués à réviser"
              value={stats.docs_a_reviser_flagues}
              icon={AlertTriangle}
              color={CRITICAL}
            />
            <Meter label="Taux de lecture moyen" pct={stats.taux_lecture_moyen} />
            <Meter label="Score moyen aux évaluations" pct={stats.score_moyen_evaluations} />
          </div>
        )}
      </div>
    </>
  );
}
