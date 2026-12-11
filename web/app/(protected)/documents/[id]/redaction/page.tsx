"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";
import DocumentSheet, {
  DocumentHeader,
  ProcedureTablesHaut,
  useFiche,
} from "@/components/documents/DocumentSheet";
import SignaturePanel, { SignatureList } from "@/components/documents/SignaturePanel";
import CommentsBlock from "@/components/documents/CommentsBlock";
import QualiteBlockBanner from "@/components/documents/QualiteBlockBanner";
import RichEditor from "@/components/documents/RichEditor";
import {
  TYPES_ASSOCIES,
  statutLabel,
  typeLabel,
  type Comment,
  type DocumentAssocie,
  type DocumentDetail,
  type Signature,
} from "@/lib/documents";

interface Template {
  id: number;
  type_document: string;
  nom: string;
  contenu_structure: string;
}

export default function RedactionPage() {
  const params = useParams();
  const documentId = params.id as string;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [contenu, setContenu] = useState("");
  const [associes, setAssocies] = useState<DocumentAssocie[]>([]);
  const [newAssocType, setNewAssocType] = useState(TYPES_ASSOCIES[0].value);
  const [newAssocTitre, setNewAssocTitre] = useState("");
  const [remarque, setRemarque] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showSignPanel, setShowSignPanel] = useState(false);
  const fiche = useFiche(documentId, `${document?.statut}-${signatures.length}`);

  function templateFor(type: string, tpls: Template[] = templates): string {
    return tpls.find((t) => t.type_document === type)?.contenu_structure ?? "";
  }

  function load() {
    apiFetch(`/documents/${documentId}`)
      .then((doc: DocumentDetail) => {
        setDocument(doc);
        setAssocies(doc.documents_associes || []);
        apiFetch("/documents/templates")
          .then((tpls: Template[]) => {
            setTemplates(tpls);
            setContenu(doc.contenu || templateFor(doc.type_document, tpls));
          })
          .catch(() => setContenu(doc.contenu || ""));
      })
      .catch((err) => setError(err.message));
    apiFetch(`/documents/${documentId}/signatures`).then(setSignatures).catch(() => {});
    apiFetch(`/documents/${documentId}/comments`).then(setComments).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [documentId]);

  async function action(fn: () => Promise<any>, ok: string) {
    setError("");
    setMessage("");
    try {
      await fn();
      setMessage(ok);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const saveDraft = () =>
    apiFetch(`/documents/${documentId}/draft`, {
      method: "PATCH",
      body: JSON.stringify({ contenu, documents_associes: associes }),
    });

  function addAssocie() {
    if (!newAssocTitre.trim()) return;
    setAssocies((prev) => [
      ...prev,
      { type_document: newAssocType, intitule: newAssocTitre.trim(), contenu: templateFor(newAssocType) },
    ]);
    setNewAssocTitre("");
  }

  function updateAssocie(i: number, patch: Partial<DocumentAssocie>) {
    setAssocies((prev) => prev.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  }

  if (error && !document) return <div className="error" style={{ padding: "2rem" }}>{error}</div>;
  if (!document) return <div style={{ padding: "2rem" }}>Chargement...</div>;

  const estRedacteur = document.mes_roles.includes("redacteur");
  const editable = estRedacteur && document.statut === "en_cours_redaction" && !document.verrouille;
  const aSigne = document.mes_signatures.includes("redacteur");

  return (
    <>
      <AppHeader title="Rédaction" />
      <div style={{ maxWidth: 900, margin: "1rem auto 0", padding: "0 1rem" }}>
        <BackButton />
      </div>
      <div className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ marginBottom: "0.25rem" }}>{document.intitule}</h2>
        <p style={{ color: "#6b7280", marginTop: 0 }}>
          {typeLabel(document.type_document)} — {document.service_nom} — Statut : {statutLabel(document.statut)}
        </p>

        <QualiteBlockBanner document={document} onChange={load} />

        {editable ? (
          <>
            <DocumentHeader
              type={document.type_document}
              titre={fiche?.titre ?? document.intitule}
              code={fiche?.code ?? ""}
              version={fiche?.version ?? ""}
              dmj={fiche?.dmj}
            />
            {document.type_document === "procedure" && fiche && (
              <>
                <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 0.25rem" }}>
                  Les tableaux « Historique des modifications », « Validation » et « Documents associés »
                  sont remplis automatiquement (signatures, versions, documents associés ajoutés ci-dessous).
                </p>
                <ProcedureTablesHaut fiche={fiche} />
              </>
            )}
            <div className="field">
              <label>
                {document.type_document === "procedure" ? "Contenu (sections 3 à 7)" : "Contenu"}
              </label>
              <RichEditor value={contenu} onChange={setContenu} minHeight={520} />
            </div>

            {document.type_document === "procedure" && (
              <div style={{ margin: "1.5rem 0" }}>
                <h3>Documents associés à la procédure</h3>
                <p style={{ color: "#6b7280", fontSize: "0.85rem", marginTop: 0 }}>
                  Chaque document associé est pré-rempli avec le template adéquat.
                </p>

                {associes.map((a, i) => (
                  <div key={i} className="card" style={{ margin: "0.75rem 0", padding: "1rem" }}>
                    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                      <strong>{typeLabel(a.type_document)}</strong>
                      <input
                        value={a.intitule}
                        onChange={(e) => updateAssocie(i, { intitule: e.target.value })}
                        style={{ flex: 1, minWidth: 200 }}
                      />
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ background: "#c0392b", padding: "0.4rem 0.7rem" }}
                        onClick={() => setAssocies((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label="Supprimer le document associé"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div style={{ marginTop: "0.75rem" }}>
                      <RichEditor
                        value={a.contenu}
                        onChange={(html) => updateAssocie(i, { contenu: html })}
                        minHeight={220}
                      />
                    </div>
                  </div>
                ))}

                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <select value={newAssocType} onChange={(e) => setNewAssocType(e.target.value)}>
                    {TYPES_ASSOCIES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newAssocTitre}
                    onChange={(e) => setNewAssocTitre(e.target.value)}
                    placeholder="Intitulé du document associé"
                    style={{ flex: 1, minWidth: 200 }}
                  />
                  <button type="button" className="btn-primary" onClick={addAssocie} disabled={!newAssocTitre.trim()}>
                    <Plus size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    Ajouter
                  </button>
                </div>
              </div>
            )}

            {error && <p className="error">{error}</p>}
            {message && <p className="success">{message}</p>}

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button className="btn-primary" onClick={() => action(saveDraft, "Brouillon sauvegardé.")}>
                Sauvegarder le brouillon
              </button>
              <button
                className="btn-primary"
                disabled={document.bloque}
                onClick={() =>
                  action(async () => {
                    await saveDraft();
                    await apiFetch(`/documents/${documentId}/submit-review`, { method: "PATCH" });
                  }, "Document soumis pour vérification au service Qualité.")
                }
              >
                Soumettre pour vérification au service Qualité
              </button>
            </div>
          </>
        ) : (
          <DocumentSheet
            id={document.id}
            type={document.type_document}
            intitule={document.intitule}
            contenu={document.contenu}
            associes={document.documents_associes}
            refreshKey={`${document.statut}-${signatures.length}`}
          />
        )}

        {!editable && (
          <>
            <SignatureList titre="Signatures" items={signatures} />

            {document.statut === "verification_validee" && (
              <p style={{ color: "#00543f" }}>
                Validé par : {document.verificateurs_ok.join(", ")}. Relisez le document : s'il est conforme,
                soumettez-le pour signature ; sinon, envoyez une remarque au(x) vérificateur(s).
              </p>
            )}

            {error && <p className="error">{error}</p>}
            {message && <p className="success">{message}</p>}

            {estRedacteur && document.statut === "verification_validee" && (
              <div style={{ marginBottom: "1.5rem" }}>
                <button
                  className="btn-primary"
                  disabled={document.bloque}
                  onClick={() =>
                    action(
                      () => apiFetch(`/documents/${documentId}/submit-signature`, { method: "PATCH" }),
                      "Document figé et soumis pour signature."
                    )
                  }
                >
                  Soumettre pour signature
                </button>

                <div className="field" style={{ marginTop: "1.5rem" }}>
                  <label>Remarque pour le(s) vérificateur(s)</label>
                  <textarea rows={3} value={remarque} onChange={(e) => setRemarque(e.target.value)} />
                </div>
                <button
                  className="btn-primary"
                  style={{ background: "#6b7280" }}
                  disabled={!remarque.trim()}
                  onClick={() =>
                    action(async () => {
                      await apiFetch(`/documents/${documentId}/back-to-verifiers`, {
                        method: "PATCH",
                        body: JSON.stringify({ commentaire: remarque }),
                      });
                      setRemarque("");
                    }, "Remarque envoyée au(x) vérificateur(s).")
                  }
                >
                  Envoyer la remarque aux vérificateurs
                </button>
              </div>
            )}

            {estRedacteur && document.statut === "en_signature" && !aSigne && !showSignPanel && (
              <button className="btn-primary" disabled={document.bloque} onClick={() => setShowSignPanel(true)}>
                Signer le document
              </button>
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
                    setMessage("Signature confirmée.");
                    load();
                  } catch (err: any) {
                    setError(err.message);
                  }
                }}
              />
            )}
          </>
        )}

        <div style={{ marginTop: "2rem" }}>
          <CommentsBlock
            documentId={documentId}
            comments={comments}
            canComment={document.mes_roles.length > 0 || document.is_qualite}
            onAdded={load}
          />
        </div>
      </div>
    </>
  );
}

