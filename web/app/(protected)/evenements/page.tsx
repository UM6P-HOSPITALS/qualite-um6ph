"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface AdverseEvent {
  id: number;
  numero_suivi: string;
  service_nom: string;
  gravite: string;
  statut: string;
  date_declaration: string;
}

interface UserRoleInfo {
  role: string;
  service: string | null;
}

interface CurrentUser {
  roles: UserRoleInfo[];
}

const GRAVITE_COLORS: Record<string, string> = {
  mineur: "#6b7280",
  majeur: "#d97706",
  grave: "#c0392b",
};

export default function EvenementsListPage() {
  const [events, setEvents] = useState<AdverseEvent[]>([]);
  const [responsableServices, setResponsableServices] = useState<string[]>([]);
  const [showCloture, setShowCloture] = useState(false);
  const [error, setError] = useState("");
  const [sites, setSites] = useState<{ id: number; nom: string }[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");

  useEffect(() => {
    apiFetch("/documents/sites").then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    const siteParam = selectedSiteId ? `&site_id=${selectedSiteId}` : "";
    apiFetch(`/events/?include_cloture=true${siteParam}`)
      .then((allEvents: AdverseEvent[]) => {
        const filtered = showCloture
          ? allEvents.filter((e) => e.statut === "cloture")
          : allEvents.filter((e) => e.statut !== "cloture");
        setEvents(filtered);
      })
      .catch((err) => setError(err.message));

    apiFetch("/auth/me")
      .then((me: CurrentUser) => {
        const services = (me.roles || [])
          .filter((r) => r.role === "responsable_service" && r.service)
          .map((r) => r.service as string);
        setResponsableServices(services);
      })
      .catch(() => {});
  }, [showCloture, selectedSiteId]);

  return (
    <>
      <AppHeader title="Événements indésirables" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
        <BackButton />
      </div>
      <div style={{ maxWidth: 800, margin: "2rem auto", padding: "0 1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>Liste des événements</h2>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              style={{ padding: "0.5rem", borderRadius: 6, border: "1px solid #ccc" }}
            >
              <option value="">Tous les sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.nom}</option>
              ))}
            </select>
            <button
              className="btn-primary"
              style={{ background: showCloture ? "#00543f" : "#6b7280" }}
              onClick={() => setShowCloture(!showCloture)}
            >
              {showCloture ? "Voir les actifs" : "Voir les clôturés"}
            </button>
            <Link href="/evenements/mes-actions">
              <button className="btn-primary" style={{ background: "#6b7280" }}>
                Mes actions
              </button>
            </Link>
            <Link href="/evenements/dashboard">
              <button className="btn-primary" style={{ background: "#6b7280" }}>
                Dashboard
              </button>
            </Link>
            <Link href="/evenements/nouvelle-declaration">
              <button className="btn-primary">+ Nouvelle déclaration</button>
            </Link>
          </div>
        </div>

        {error && <p className="error">{error}</p>}
        {events.length === 0 && (
          <p>{showCloture ? "Aucun événement clôturé." : "Aucun événement actif."}</p>
        )}

        {events.map((e) => {
          const isResponsableDeCeService = responsableServices.includes(e.service_nom);

          return (
            <div key={e.id} className="card" style={{ margin: "1rem 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <div>
                  <strong>{e.numero_suivi}</strong> — {e.service_nom}
                  <div style={{ fontSize: "0.85rem", color: "#6b7280", marginTop: "0.25rem" }}>
                    Gravité :{" "}
                    <span style={{ color: GRAVITE_COLORS[e.gravite] || "#6b7280", fontWeight: 600 }}>
                      {e.gravite}
                    </span>{" "}
                    — Statut : {e.statut} — Déclaré le {new Date(e.date_declaration).toLocaleDateString()}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <Link href={`/evenements/${e.id}/analyse`}>
                    <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                      Analyse
                    </button>
                  </Link>
                  <Link href={`/evenements/${e.id}/actions`}>
                    <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                      Actions
                    </button>
                  </Link>
                  <Link href={`/evenements/${e.id}/cloture`}>
                    <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                      Clôturer
                    </button>
                  </Link>
                  {isResponsableDeCeService ? (
                    <Link href={`/evenements/${e.id}/completion-major`}>
                      <button className="btn-primary" style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}>
                        Compléter (major)
                      </button>
                    </Link>
                  ) : (
                    <button
                      className="btn-primary"
                      disabled
                      title="Réservé au responsable de ce service"
                      style={{
                        fontSize: "0.85rem",
                        padding: "0.5rem 0.9rem",
                        background: "#d1d5db",
                        cursor: "not-allowed",
                        color: "#6b7280",
                      }}
                    >
                      Compléter (major)
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}