"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import { Plus, Trash2 } from "lucide-react";
import BackButton from "@/components/BackButton";

interface QuestionDraft {
  question: string;
  choix: string[];
  bonne_reponse_index: number;
}

interface ExistingQuiz {
  id: number;
  titre: string;
  questions: { id: number; question: string; choix: string[] }[];
}

export default function FormationPage() {
  const params = useParams();
  const documentId = params.id;

  const [existingQuiz, setExistingQuiz] = useState<ExistingQuiz | null>(null);
  const [titre, setTitre] = useState("");
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { question: "", choix: ["", ""], bonne_reponse_index: 0 },
  ]);
  const [emails, setEmails] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    apiFetch(`/documents/${documentId}/quiz`)
      .then(setExistingQuiz)
      .catch(() => setExistingQuiz(null));
  }, [documentId]);

  function addQuestion() {
    setQuestions([...questions, { question: "", choix: ["", ""], bonne_reponse_index: 0 }]);
  }

  function removeQuestion(index: number) {
    setQuestions(questions.filter((_, i) => i !== index));
  }

  function updateQuestion(index: number, field: string, value: any) {
    const updated = [...questions];
    (updated[index] as any)[field] = value;
    setQuestions(updated);
  }

  function addChoice(qIndex: number) {
    const updated = [...questions];
    updated[qIndex].choix.push("");
    setQuestions(updated);
  }

  function updateChoice(qIndex: number, cIndex: number, value: string) {
    const updated = [...questions];
    updated[qIndex].choix[cIndex] = value;
    setQuestions(updated);
  }

  function removeChoice(qIndex: number, cIndex: number) {
    const updated = [...questions];
    updated[qIndex].choix.splice(cIndex, 1);
    if (updated[qIndex].bonne_reponse_index >= updated[qIndex].choix.length) {
      updated[qIndex].bonne_reponse_index = 0;
    }
    setQuestions(updated);
  }

  async function handleCreateQuiz() {
    setError("");
    setMessage("");
    try {
      const result = await apiFetch(`/documents/${documentId}/quiz`, {
        method: "POST",
        body: JSON.stringify({ titre, questions }),
      });
      setExistingQuiz(result);
      setMessage("Quiz créé avec succès.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCreateAttendance() {
    setError("");
    setMessage("");
    try {
      const participant_emails = emails
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);

      const result = await apiFetch(`/documents/${documentId}/attendance-lists`, {
        method: "POST",
        body: JSON.stringify({ participant_emails }),
      });
      setMessage(`Liste de présence créée — quiz envoyé à ${result.nb_participants} participant(s).`);
      setEmails("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Gestion de la formation" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div style={{ maxWidth: 800, margin: "2rem auto" }}>
        {error && <p className="error">{error}</p>}
        {message && <p className="success">{message}</p>}

        {/* Section Quiz */}
        <div className="card">
          <h2>Quiz d'évaluation</h2>

          {existingQuiz ? (
            <div>
              <p className="success">Un quiz existe déjà pour ce document : « {existingQuiz.titre} »</p>
              <ul>
                {existingQuiz.questions.map((q) => (
                  <li key={q.id} style={{ marginBottom: "0.5rem" }}>
                    {q.question}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="field">
                <label>Titre du quiz</label>
                <input value={titre} onChange={(e) => setTitre(e.target.value)} />
              </div>

              {questions.map((q, qi) => (
                <div
                  key={qi}
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "1rem",
                    marginBottom: "1rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>Question {qi + 1}</strong>
                    {questions.length > 1 && (
                      <button
                        onClick={() => removeQuestion(qi)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "#c0392b" }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>

                  <div className="field">
                    <label>Intitulé de la question</label>
                    <input
                      value={q.question}
                      onChange={(e) => updateQuestion(qi, "question", e.target.value)}
                    />
                  </div>

                  <label style={{ fontWeight: 600, fontSize: "0.9rem" }}>Réponses (coche la bonne)</label>
                  {q.choix.map((c, ci) => (
                    <div key={ci} style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
                      <input
                        type="radio"
                        name={`correct-${qi}`}
                        checked={q.bonne_reponse_index === ci}
                        onChange={() => updateQuestion(qi, "bonne_reponse_index", ci)}
                      />
                      <input
                        value={c}
                        onChange={(e) => updateChoice(qi, ci, e.target.value)}
                        style={{ flex: 1, padding: "0.4rem", border: "1px solid #ccc", borderRadius: 4 }}
                      />
                      {q.choix.length > 2 && (
                        <button
                          onClick={() => removeChoice(qi, ci)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "#c0392b" }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    onClick={() => addChoice(qi)}
                    style={{
                      background: "none",
                      border: "1px dashed #ccc",
                      borderRadius: 4,
                      padding: "0.3rem 0.6rem",
                      cursor: "pointer",
                      fontSize: "0.85rem",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.3rem",
                    }}
                  >
                    <Plus size={14} /> Ajouter une réponse
                  </button>
                </div>
              ))}

              <button className="btn-primary" onClick={addQuestion} style={{ marginRight: "0.75rem" }}>
                + Ajouter une question
              </button>
              <button className="btn-primary" onClick={handleCreateQuiz}>
                Créer le quiz
              </button>
            </>
          )}
        </div>

        {/* Section Liste de présence */}
        <div className="card" style={{ marginTop: "1.5rem" }}>
          <h2>Liste de présence</h2>
          <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>
            À la création, le quiz est envoyé automatiquement à chaque participant listé ci-dessous.
          </p>
          <div className="field">
            <label>Emails des participants (séparés par une virgule)</label>
            <textarea value={emails} onChange={(e) => setEmails(e.target.value)} rows={3} />
          </div>
          <button className="btn-primary" onClick={handleCreateAttendance} disabled={!existingQuiz}>
            Créer la liste et envoyer le quiz
          </button>
          {!existingQuiz && (
            <p style={{ fontSize: "0.85rem", color: "#9ca3af", marginTop: "0.5rem" }}>
              Crée d'abord le quiz avant de créer une liste de présence.
            </p>
          )}
        </div>
      </div>
    </>
  );
}