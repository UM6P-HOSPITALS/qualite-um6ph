"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface NotificationItem {
  id: number;
  titre: string;
  message: string;
  lien: string | null;
  lu: boolean;
  date: string;
}

export default function NotificationsBell() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  function load() {
    apiFetch("/notifications")
      .then(setNotifications)
      .catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.lu).length;

  async function handleOpenNotification(n: NotificationItem) {
    setOpen(false);
    if (!n.lu) {
      try {
        await apiFetch(`/notifications/${n.id}/read`, { method: "PATCH" });
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, lu: true } : x)));
      } catch {}
    }
    if (n.lien) {
      router.push(n.lien);
    }
  }

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <button
        className="app-header-logout"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        style={{ position: "relative" }}
        aria-label="Notifications"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              background: "#c0392b",
              color: "white",
              borderRadius: 999,
              fontSize: "0.65rem",
              fontWeight: 700,
              minWidth: 16,
              height: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 3px",
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 0.5rem)",
            right: 0,
            width: 340,
            maxHeight: 420,
            overflowY: "auto",
            background: "white",
            borderRadius: 10,
            boxShadow: "0 8px 30px rgba(0,0,0,0.2)",
            zIndex: 100,
          }}
        >
          {notifications.length === 0 ? (
            <p style={{ padding: "1rem", color: "#6b7280", fontSize: "0.9rem" }}>
              Aucune notification.
            </p>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => handleOpenNotification(n)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  background: n.lu ? "white" : "rgba(57, 181, 74, 0.08)",
                  border: "none",
                  borderBottom: "1px solid #e5e7eb",
                  padding: "0.75rem 1rem",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#00543f" }}>
                  {n.titre}
                </div>
                <div style={{ fontSize: "0.82rem", color: "#374151", marginTop: "0.2rem" }}>
                  {n.message}
                </div>
                <div style={{ fontSize: "0.7rem", color: "#9ca3af", marginTop: "0.3rem" }}>
                  {new Date(n.date).toLocaleString()}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
