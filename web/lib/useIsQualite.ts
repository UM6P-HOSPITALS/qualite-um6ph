"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

// true si l'utilisateur connecté a le rôle « qualite » ; null pendant le chargement.
export function useIsQualite(): boolean | null {
  const [isQualite, setIsQualite] = useState<boolean | null>(null);
  useEffect(() => {
    apiFetch("/auth/me")
      .then((me: any) => setIsQualite((me.roles || []).some((r: any) => r.role === "qualite")))
      .catch(() => setIsQualite(false));
  }, []);
  return isQualite;
}
