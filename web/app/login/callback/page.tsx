"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Retour du SSO Microsoft : le backend redirige ici avec le JWT dans le
// fragment (#token=...), qui n'est jamais envoyé à un serveur.
export default function LoginCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (token) {
      localStorage.setItem("token", token);
      window.history.replaceState(null, "", "/login/callback");
      router.replace("/dashboard");
    } else {
      router.replace("/login?sso_error=" + encodeURIComponent("Connexion Microsoft échouée."));
    }
  }, [router]);

  return <div style={{ padding: "2rem", textAlign: "center" }}>Connexion en cours…</div>;
}
