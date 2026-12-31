"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { VocabularyImage } from "../../../../lib/vocabulary-image";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";
type Summary = { id: string; score: number; questionCount: number; completedAt: string; publishedRevision: number };
type History = { assignment: { title: string; courseId: string }; attempts: Summary[] };
type Review = {
  id: string; score: number; questionCount: number; completedAt: string;
  questions: {
    id: string; title: string; imageAssetId?: string;
    choices: { id: string; text: string }[];
    correctChoiceId: string; selectedChoiceId: string | null;
    explanation: string; timedOut: boolean; isCorrect: boolean; recorded: boolean;
  }[];
};

async function request<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${api}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(", ") : data.message || "Request failed");
  return data as T;
}

export default function VocabularyHistory() {
  const assignmentId = useParams<{ assignmentId: string }>().assignmentId;
  const [token, setToken] = useState("");
  const [history, setHistory] = useState<History | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const raw = sessionStorage.getItem("studentSession");
      if (!raw) { setMessage("Sign in with your student ID first."); setLoading(false); return; }
      try {
        const current = JSON.parse(raw) as { token: string };
        setToken(current.token);
        void request<History>(`/assignments/${assignmentId}/vocabulary/attempts/completed`, current.token)
          .then(async (loaded) => {
            if (!active) return;
            setHistory(loaded);
            if (loaded.attempts.length) {
              const detail = await request<Review>(`/vocabulary-attempts/${loaded.attempts[0].id}/review`, current.token);
              if (active) setReview(detail);
            }
          })
          .catch((error) => { if (active) setMessage(error.message); })
          .finally(() => { if (active) setLoading(false); });
      } catch { setMessage("Sign in with your student ID first."); setLoading(false); }
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [assignmentId]);

  async function select(id: string) {
    if (!token || review?.id === id) return;
    setLoading(true);
    setMessage("");
    try { setReview(await request<Review>(`/vocabulary-attempts/${id}/review`, token)); }
    catch (error) { setMessage((error as Error).message); }
    finally { setLoading(false); }
  }

  const returnUrl = history ? `/?course=${history.assignment.courseId}&tab=vocabulary` : "/";
  return <main className="vocab-play-page vocab-history-page">
    <header className="vocab-play-header"><Link href={returnUrl}>← Vocabulary Check</Link><strong>Review completed checks</strong><span>Read only</span></header>
    {message && <div className="vocab-play-alert" role="alert">{message}</div>}
    {loading && !history && <p className="vocab-play-loading">Loading completed checks…</p>}
    {history && <>
      <h1>{history.assignment.title}</h1>
      {!history.attempts.length ? <p>No completed checks yet.</p> : <div className="vocab-history-layout">
        <nav className="vocab-history-list" aria-label="Completed attempts">
          {history.attempts.map((item) => <button key={item.id} type="button" aria-current={review?.id === item.id ? "true" : undefined} disabled={loading} onClick={() => void select(item.id)}>
            <strong>{item.score}/{item.questionCount} correct</strong>
            <span>{new Date(item.completedAt).toLocaleString()}</span>
          </button>)}
        </nav>
        {review && <div className="vocab-history-detail">
          <p>{review.score}/{review.questionCount} correct · {new Date(review.completedAt).toLocaleString()}</p>
          {review.questions.map((question, index) => <section className="vocab-review-card" key={question.id}>
            <span>Question {index + 1}</span><h2>{question.title}</h2>
            {question.imageAssetId && token && <VocabularyImage assetId={question.imageAssetId} token={token} alt={question.title} />}
            <ul>{question.choices.map((choice) => <li key={choice.id} className={choice.id === question.correctChoiceId ? "correct" : choice.id === question.selectedChoiceId ? "incorrect" : ""}>
              {choice.text}{choice.id === question.correctChoiceId && <strong>Correct answer</strong>}{choice.id === question.selectedChoiceId && <span>Your answer</span>}
            </li>)}</ul>
            <p>{!question.recorded ? "Answer details were not saved for this older attempt." : question.timedOut ? "Time ran out." : question.isCorrect ? "You answered correctly." : "You answered incorrectly."}</p>
            {question.recorded && question.explanation && <p>{question.explanation}</p>}
          </section>)}
        </div>}
      </div>}
    </>}
  </main>;
}
