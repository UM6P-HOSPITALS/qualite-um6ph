"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface DashboardData {
  total_evenements: number;
  taux_cloture: number;
  delai_moyen_jours: number;
  repartition_gravite: Record<string, number>;
  repartition_par_service: Record<string, number>;
  tendance_mensuelle: { mois: string; count: number }[];
}

export default function DashboardEIPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/events/dashboard").then(setData).catch((err) => setError(err.message));
  }, []);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  if (error) return <p className="error" style={{ padding: "2rem" }}>{error}</p>;
  if (!data) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  const graviteData = Object.entries(data.repartition_gravite).map(([name, count]) => ({ name, count }));
  const serviceData = Object.entries(data.repartition_par_service).map(([name, count]) => ({ name, count }));

  async function downloadExport(path: string, filename: string) {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    alert("Erreur lors du téléchargement");
    return;
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}

  return (
    <>
      <AppHeader title="Dashboard événements indésirables" />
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
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>{data.total_evenements}</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Total événements</div>
          </div>
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>
              {Math.round(data.taux_cloture * 100)}%
            </div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Taux de clôture</div>
          </div>
          <div className="card" style={{ margin: 0, textAlign: "center" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, color: "#00543f" }}>{data.delai_moyen_jours}j</div>
            <div style={{ color: "#6b7280", fontSize: "0.9rem" }}>Délai moyen de traitement</div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Répartition par gravité</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={graviteData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#00543f" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Répartition par service</h3>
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

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Tendance mensuelle</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data.tendance_mensuelle}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mois" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#00543f" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div style={{ display: "flex", gap: "0.75rem" }}>
  <button
    className="btn-primary"
    onClick={() => downloadExport("/events/export/excel", "evenements_indesirables.xlsx")}
  >
    Exporter en Excel
  </button>
  <button
    className="btn-primary"
    onClick={() => downloadExport("/events/export/pdf", "evenements_indesirables.pdf")}
  >
    Exporter en PDF
  </button>
</div>
      </div>
    </>
  );
}