"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function BackButton() {
  const router = useRouter();

  return (
    <button
      onClick={() => router.back()}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.4rem",
        background: "none",
        border: "none",
        color: "#00543f",
        fontWeight: 600,
        cursor: "pointer",
        padding: "0.5rem 0",
        fontSize: "0.9rem",
      }}
    >
      <ArrowLeft size={16} />
      Retour
    </button>
  );
}