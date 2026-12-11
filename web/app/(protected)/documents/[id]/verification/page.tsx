"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import DocumentSheet from "@/components/documents/DocumentSheet";
import SignaturePanel, { SignatureList } from "@/components/documents/SignaturePanel";
import CommentsBlock from "@/components/documents/CommentsBlock";
import QualiteBlockBanner from "@/components/documents/QualiteBlockBanner";
import {
  statutLabel,
  typeLabel,
  type Comment,
  type DocumentDetail,
  type Signature,
} from "@/lib/documents";

interface Service {
  id: number;
  nom: string;
}

export default function VerificationPage() {
  const params = useParams();
  const documentId = params.id as string;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [destinataires, setDestinataires] = useState<number[]>([]);
  const [revueCommentaire, setRevueCommentaire] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showSignPanel, setShowSignPanel] = useState(false);
  // Contenu en cours d'édition en ligne (Qualité / vérificateur)
  const [brouillon, setBrouillon] = useState("");

  function load() {
    apiFetch(`/documents/${documentId}`)
      .then((doc: DocumentDetail) => {
        setDocument(doc);
        setBrouillon(doc.contenu || "");
      })
      .catch((err) => setError(err.message));
    apiFetch(`/documents/${documentId}/comments`).then(setComments).catch(() => {});
    apiFetch(`/documents/${documentId}/signatures`).then(setSignatures).catch(() => {});
  }

  useEffect(() => {
    load();
    apiFetch("/documents/services").then(setServices).catch(() => {});
  }, [documentId]);

  // Enregistre les modifications en ligne si besoin (aussi avant chaque action)
  async function enregistrer() {
    if (!document || brouillon === (document.contenu || "")) return;
    await apiFetch(`/documents/${documentId}/contenu`, {
      method: "PATCH",
      body: JSON.stringify({ contenu: brouillon }),
    });
  }

  async function action(fn: () => Promise<any>, ok: string) {
    setError("");
    setMessage("");
    try {
      if (peutModifier) await enregistrer();
      await fn();
      setMessage(ok);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const patch = (path: string, body?: unknown) =>
    apiFetch(`/documents/${documentId}/${path}`, {
      method: "PATCH",
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const estVerificateur = !!document?.mes_roles.includes("verificateur");
  // Édition en ligne : Qualité pendant sa vérification, vérificateur pendant la sienne
  const peutModifier =
    !!document &&
    !document.verrouille &&
    ((document.statut === "en_revue_qualite" && document.is_qualite) ||
      (document.statut === "en_cours_verification" && estVerificateur));
  const modifie = !!document && brouillon !== (document.contenu || "");

  if (error && !document) return <div className="error" style={{ padding: "2rem" }}>{error}</div>;
  if (!document) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  const s = document.statut;
  const aValide = document.verificateurs_ok.includes(document.mon_email);
  const aSigne = document.mes_signatures.includes("verificateur");
  const autresServices = services.filter((sv) => sv.nom !== document.service_nom);

  return (
    <>
      <AppHeader title="Vérification" />
      <div style={{ maxWidth: 900, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ marginBottom: "0.25rem" }}>{document.intitule}</h2>
        <p style={{ color: "#6b7280", marginTop: 0 }}>
          {typeLabel(document.type_document)} — {document.service_nom} — Statut : {statutLabel(s)}
        </p>
        <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>
          Rédacteur(s) : {document.redacteurs.join(", ") || "—"} · Vérificateur(s) :{" "}
          {document.verificateurs.join(", ") || "—"}
          {document.verificateurs_ok.length > 0 && ` · Validé par : ${document.verificateurs_ok.join(", ")}`}
        </p>

        <QualiteBlockBanner document={document} onChange={load} />

        {peutModifier && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
              flexWrap: "wrap",
              background: "#ecfdf5",
              border: "1px solid #a7f3d0",
              borderRadius: 8,
              padding: "0.6rem 1rem",
              marginBottom: "1rem",
            }}
          >
            <span style={{ color: "#065f46", fontSize: "0.9rem" }}>
              Mode écriture : vous pouvez modifier le contenu du document directement ci-dessous.
              {modifie ? " — Modifications non enregistrées" : ""}
            </span>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {modifie && (
                <button
                  className="btn-primary"
                  style={{ background: "#9ca3af", fontSize: "0.85rem", padding: "0.4rem 0.9rem" }}
                  onClick={() => setBrouillon(document.contenu || "")}
                >
                  Annuler les modifications
                </button>
              )}
              <button
                className="btn-primary"
                style={{ fontSize: "0.85rem", padding: "0.4rem 0.9rem" }}
                disabled={!modifie}
                onClick={() => action(async () => {}, "Modifications enregistrées.")}
              >
                Enregistrer
              </button>
            </div>
          </div>
        )}

        <DocumentSheet
          id={document.id}
          type={document.type_document}
          intitule={document.intitule}
          contenu={document.contenu}
          associes={document.documents_associes}
          refreshKey={`${document.statut}-${signatures.length}-${document.contenu?.length ?? 0}`}
          edition={peutModifier ? { valeur: brouillon, onChange: setBrouillon } : undefined}
        />

        <SignatureList titre="Signatures" items={signatures} />

        <CommentsBlock
          documentId={documentId}
          comments={comments}
          canComment={document.mes_roles.length > 0 || document.is_qualite || document.is_approbateur}
          onAdded={load}
          aide={
            estVerificateur
              ? "Votre commentaire est envoyé au(x) rédacteur(s) et au service Qualité."
              : undefined
          }
        />

        {error && <p className="error">{error}</p>}
        {message && <p className="success">{message}</p>}

        {/* 1re vérification par le service Qualité */}
        {s === "en_revue_qualite" && document.is_qualite && (
          <div style={{ marginBottom: "1.5rem" }}>
            <h3>Vérification Qualité</h3>
            <div className="field">
              <label>Remarques (optionnel, jointes au renvoi)</label>
              <textarea rows={3} value={revueCommentaire} onChange={(e) => setRevueCommentaire(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                className="btn-primary"
                style={{ background: "#6b7280" }}
                onClick={() =>
                  action(async () => {
                    await patch("qualite-review", { action: "renvoyer", commentaire: revueCommentaire });
                    setRevueCommentaire("");
                  }, "Document renvoyé au rédacteur pour modification.")
                }
              >
                Renvoyer au rédacteur
              </button>
              <button
                className="btn-primary"
                disabled={document.bloque}
                onClick={() =>
                  action(async () => {
                    await patch("qualite-review", { action: "transmettre", commentaire: revueCommentaire });
                    setRevueCommentaire("");
                  }, "Document soumis aux vérificateurs — statut : en cours de vérification.")
                }
              >
                Soumettre aux vérificateurs
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
          {/* Vérificateur */}
          {estVerificateur && (s === "en_cours_verification" || s === "verification_validee") && (
            <button
              className="btn-primary"
              style={{ background: "#6b7280" }}
              onClick={() => action(() => patch("return-to-author"), "Document renvoyé au rédacteur et au service Qualité.")}
            >
              Retourner au rédacteur
            </button>
          )}

          {estVerificateur && s === "en_cours_verification" && !aValide && (
            <button
              className="btn-primary"
              disabled={document.bloque}
              onClick={() =>
                action(
                  () => apiFetch(`/documents/${documentId}/verifier-approve`, { method: "POST" }),
                  "Document validé — envoyé au rédacteur."
                )
              }
            >
              Valider le document
            </button>
          )}

          {estVerificateur && s === "en_signature" && !aSigne && document.redacteurs_ont_signe && !showSignPanel && (
            <button className="btn-primary" disabled={document.bloque} onClick={() => setShowSignPanel(true)}>
              Signer le document
            </button>
          )}

          {/* Qualité */}
          {s === "verifie" && document.is_qualite && (
            <button
              className="btn-primary"
              disabled={document.bloque}
              onClick={() =>
                action(() => patch("submit-validation"), "Document soumis pour approbation — approbateur(s) notifié(s).")
              }
            >
              Soumettre pour approbation
            </button>
          )}
        </div>

        {estVerificateur && s === "en_signature" && !aSigne && !document.redacteurs_ont_signe && (
          <p style={{ color: "#6b7280" }}>En attente de la signature du/des rédacteur(s) avant la vôtre.</p>
        )}
        {estVerificateur && s === "en_cours_verification" && aValide && (
          <p style={{ color: "#6b7280" }}>Vous avez validé ce document — en attente des autres vérificateurs.</p>
        )}

        {s === "valide" && document.is_qualite && (
          <div style={{ marginTop: "1rem" }}>
            <h3>Diffusion</h3>
            <p style={{ color: "#6b7280", fontSize: "0.85rem", marginTop: 0 }}>
              Le document est diffusé au service {document.service_nom}. Ajoutez les autres services destinataires :
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                gap: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: 6,
                padding: "0.75rem",
                marginBottom: "1rem",
              }}
            >
              {autresServices.map((sv) => (
                <label key={sv.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                  <input
                    type="checkbox"
                    checked={destinataires.includes(sv.id)}
                    onChange={() =>
                      setDestinataires((prev) =>
                        prev.includes(sv.id) ? prev.filter((x) => x !== sv.id) : [...prev, sv.id]
                      )
                    }
                  />
                  {sv.nom}
                </label>
              ))}
            </div>
            <button
              className="btn-primary"
              disabled={document.bloque}
              onClick={() =>
                action(() => patch("publish", { service_ids: destinataires }), "Document diffusé.")
              }
            >
              Publier le document
            </button>
          </div>
        )}

        {showSignPanel && (
          <SignaturePanel
            titre="Signature électronique"
            certificationTexte="Je certifie avoir vérifié le contenu de ce document et j'appose ma signature électronique en toute connaissance de cause."
            boutonLabel="Confirmer la signature"
            onCancel={() => setShowSignPanel(false)}
            onConfirm={async (data) => {
              setError("");
              try {
                await apiFetch(`/documents/${documentId}/sign`, { method: "POST", body: JSON.stringify(data) });
                setShowSignPanel(false);
                setMessage("Document signé électroniquement.");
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
