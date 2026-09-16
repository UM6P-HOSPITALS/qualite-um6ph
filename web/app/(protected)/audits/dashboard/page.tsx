"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface DashboardData {
  total_programmes: number;
  taux_realisation: number;
  repartition_statuts: Record<string, number>;
  total_non_conformites: number;
  repartition_non_conformites: Record<string, number>;
  taux_conformite_moyen: number;
  repartition_par_service: Record<string, number>;
}

const STATUT_LABELS: Record<string, string> = {
  planifie: "Planifié",
  en_cours: "En cours",
  realise: "Réalisé",
};

export default function DashboardAuditPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/audits/dashboard").then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="error" style={{ padding: "2rem" }}>{error}</p>;
  if (!data) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  const statutsData = Object.entries(data.repartition_statuts).map(([k, v]) => ({
    name: STATUT_LABELS[k] || k,
    count: v,
  }));
  const ncData = Object.entries(data.repartition_non_conformites).map(([k, v]) => ({
    name: k,
    count: v,
  }));
  const serviceData = Object.entries(data.repartition_par_service).map(([k, v]) => ({
    name: k,
    count: v,
  }));

  return (
    <>
      <AppHeader title="Dashboard Audits" />
      <div style={{ maxWidth: 900, margin: "2rem auto", padding: "0 1rem" }}>
        <BackButton />

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "1.5rem",
            margin: "1.5rem 0",
          }}
        >
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>{data.total_programmes}</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Programmes d'audit</div>
          </div>
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>{data.taux_realisation}%</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Taux de réalisation</div>
          </div>
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>{data.taux_conformite_moyen}%</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Conformité moyenne</div>
          </div>
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#c0392b" }}>{data.total_non_conformites}</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Non-conformités relevées</div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Répartition par statut</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={statutsData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#00543f" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Non-conformités par classification</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={ncData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#c0392b" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Répartition par service / processus / thématique</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={serviceData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#39b54a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}