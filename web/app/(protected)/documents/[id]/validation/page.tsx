"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import DocumentSheet from "@/components/documents/DocumentSheet";
import SignaturePanel, { SignatureList } from "@/components/documents/SignaturePanel";
import CommentsBlock from "@/components/documents/CommentsBlock";
import { statutLabel, typeLabel, type Comment, type DocumentDetail, type Signature } from "@/lib/documents";

interface Validation {
  id: number;
  user_email: string;
  role_direction: string;
  nom_signature: string;
  date: string;
}

export default function ApprobationPage() {
  const params = useParams();
  const documentId = params.id as string;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [validations, setValidations] = useState<Validation[]>([]);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showPanel, setShowPanel] = useState(false);

  function load() {
    apiFetch(`/documents/${documentId}`).then(setDocument).catch((err) => setError(err.message));
    apiFetch(`/documents/${documentId}/validations`).then(setValidations).catch(() => {});
    apiFetch(`/documents/${documentId}/signatures`).then(setSignatures).catch(() => {});
    apiFetch(`/documents/${documentId}/comments`).then(setComments).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [documentId]);

  if (error && !document) return <div className="error" style={{ padding: "2rem" }}>{error}</div>;
  if (!document) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  const peutApprouver = document.statut === "en_attente_validation" && document.approbation_attendue;

  return (
    <>
      <AppHeader title="Approbation" />
      <div style={{ maxWidth: 900, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ marginBottom: "0.25rem" }}>{document.intitule}</h2>
        <p style={{ color: "#6b7280", marginTop: 0 }}>
          {typeLabel(document.type_document)} — {document.service_nom} — Statut : {statutLabel(document.statut)}
        </p>

        <DocumentSheet
          id={document.id}
          type={document.type_document}
          intitule={document.intitule}
          contenu={document.contenu}
          associes={document.documents_associes}
          refreshKey={`${document.statut}-${signatures.length}-${validations.length}`}
        />

        <SignatureList titre="Signatures" items={signatures} />
        <SignatureList
          titre="Approbations"
          items={validations.map((v) => ({ ...v, role_signataire: v.role_direction }))}
        />

        <CommentsBlock
          documentId={documentId}
          comments={comments}
          canComment={document.is_approbateur || document.is_qualite}
          onAdded={load}
          aide="En cas de remarque, votre commentaire est envoyé au(x) vérificateur(s) et au service Qualité."
        />

        {error && <p className="error">{error}</p>}
        {message && <p className="success">{message}</p>}

        {peutApprouver && !showPanel && (
          <button className="btn-primary" disabled={document.bloque} onClick={() => setShowPanel(true)}>
            Approuver
          </button>
        )}
        {document.bloque && (
          <p className="error">Document bloqué par le service Qualité : {document.motif_blocage}</p>
        )}

        {showPanel && (
          <SignaturePanel
            titre="Signature d'approbation"
            certificationTexte="Je certifie avoir examiné ce document et j'autorise son approbation."
            boutonLabel="Confirmer l'approbation"
            onCancel={() => setShowPanel(false)}
            onConfirm={async (data) => {
              setError("");
              setMessage("");
              try {
                await apiFetch(`/documents/${documentId}/validate`, { method: "POST", body: JSON.stringify(data) });
                setShowPanel(false);
                setMessage("Document approuvé.");
                load();
              } catch (err: any) {
                setError(err.message);
              }
            }}
          />
        )}
      </div>
    </>
  );
}
