"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface Question {
  id: number;
  question: string;
  choix: string[];
}

interface QuizData {
  id: number;
  titre: string;
  questions: Question[];
}

export default function QuizPage() {
  const params = useParams();
  const documentId = params.id;

  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [reponses, setReponses] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  useEffect(() => {
    apiFetch(`/documents/${documentId}/quiz`)
      .then((q: QuizData) => {
        setQuiz(q);
        setReponses(new Array(q.questions.length).fill(-1));
      })
      .catch((err) => setError(err.message));
  }, [documentId]);

  function selectAnswer(questionIndex: number, choiceIndex: number) {
    const updated = [...reponses];
    updated[questionIndex] = choiceIndex;
    setReponses(updated);
  }

  async function handleSubmit() {
    if (!quiz) return;
    setError("");
    try {
      const res = await apiFetch(`/documents/quiz/${quiz.id}/attempt`, {
        method: "POST",
        body: JSON.stringify({ reponses }),
      });
      setResult({ score: res.score, total: res.total });
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (error && !quiz) return <div className="error">{error}</div>;
  if (!quiz) return <div>Chargement...</div>;

  return (
    <>
      <AppHeader title="Quiz d'évaluation" />
      <div style={{ maxWidth: 700, margin: "1rem auto 0" }}>
  <BackButton />
</div>
      <div className="card" style={{ maxWidth: 700 }}>
        <h2>{quiz.titre}</h2>

        {result ? (
          <p className="success" style={{ fontSize: "1.2rem" }}>
            Résultat : {result.score} / {result.total} bonnes réponses.
          </p>
        ) : (
          <>
            {quiz.questions.map((q, qi) => (
              <div key={q.id} style={{ marginBottom: "1.5rem" }}>
                <p style={{ fontWeight: 700 }}>{q.question}</p>
                {q.choix.map((c, ci) => (
                  <label key={ci} style={{ display: "block", marginBottom: "0.4rem" }}>
                    <input
                      type="radio"
                      name={`q${qi}`}
                      checked={reponses[qi] === ci}
                      onChange={() => selectAnswer(qi, ci)}
                    />{" "}
                    {c}
                  </label>
                ))}
              </div>
            ))}

            {error && <p className="error">{error}</p>}

            <button
              className="btn-primary"
              onClick={handleSubmit}
              disabled={reponses.includes(-1)}
            >
              Soumettre mes réponses
            </button>
          </>
        )}
      </div>
    </>
  );
}