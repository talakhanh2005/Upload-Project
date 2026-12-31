"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { VocabularyImage } from "../../../lib/vocabulary-image";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";
type Question = { id: string; title: string; imageAssetId?: string; choices: { id: string; text: string }[] };
type Score = { score: number; questionCount: number; percent: number };
type AttemptView = {
  id: string;
  status: "IN_PROGRESS" | "COMPLETED";
  phase: "QUESTION" | "FEEDBACK";
  assignment: { title: string; instructions?: string; courseId: string };
  questionIndex: number;
  questionCount: number;
  serverNow: string;
  deadlineAt?: string;
  feedbackUntil?: string;
  question?: Question;
  feedback?: { selectedChoiceId: string | null; correct: boolean; timedOut: boolean; correctChoiceId: string; explanation: string };
  score?: number;
  best?: Score | null;
};
type Session = { token: string };

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(", ") : data.message || "Request failed");
  return data as T;
}

export default function VocabularyPlayer() {
  const assignmentId = useParams<{ assignmentId: string }>().assignmentId;
  const [session, setSession] = useState<Session | null>(null);
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const answerInFlight = useRef(false);
  const nextInFlight = useRef(false);

  const accept = useCallback((loaded: AttemptView) => {
    setAttempt(loaded);
    setClockOffset(Date.parse(loaded.serverNow) - Date.now());
    setNow(Date.now());
    setMessage("");
  }, []);
  const start = useCallback(async (active: Session) => {
    setBusy(true);
    try {
      accept(await request<AttemptView>(`/assignments/${assignmentId}/vocabulary/attempts`, active.token, { method: "POST" }));
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }, [accept, assignmentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const raw = sessionStorage.getItem("studentSession");
      if (!raw) { setMessage("Sign in with your student ID first."); return; }
      try {
        const active = JSON.parse(raw) as Session;
        setSession(active);
        void start(active);
      } catch { setMessage("Sign in with your student ID first."); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [start]);

  const sendAnswer = useCallback(async (choiceId?: string) => {
    if (!session || !attempt || !attempt.question || attempt.status !== "IN_PROGRESS" || attempt.phase !== "QUESTION" || answerInFlight.current) return;
    answerInFlight.current = true;
    setBusy(true);
    try {
      accept(await request<AttemptView>(`/vocabulary-attempts/${attempt.id}/answer`, session.token, {
        method: "POST", body: JSON.stringify({ questionId: attempt.question.id, ...(choiceId ? { choiceId } : {}) }),
      }));
    } catch (error) { setMessage((error as Error).message); }
    finally { answerInFlight.current = false; setBusy(false); }
  }, [accept, attempt, session]);
  const advance = useCallback(async () => {
    if (!session || !attempt || attempt.status !== "IN_PROGRESS" || attempt.phase !== "FEEDBACK" || nextInFlight.current) return;
    nextInFlight.current = true;
    setBusy(true);
    try {
      accept(await request<AttemptView>(`/vocabulary-attempts/${attempt.id}/next`, session.token, { method: "POST" }));
    } catch (error) { setMessage((error as Error).message); }
    finally { nextInFlight.current = false; setBusy(false); }
  }, [accept, attempt, session]);

  useEffect(() => {
    if (!attempt || attempt.status === "COMPLETED") return;
    const deadline = attempt.phase === "QUESTION" ? attempt.deadlineAt : attempt.feedbackUntil;
    if (!deadline) return;
    const tick = window.setInterval(() => setNow(Date.now()), 100);
    const delay = Math.max(0, Date.parse(deadline) - (Date.now() + clockOffset));
    const timer = window.setTimeout(() => {
      if (attempt.phase === "QUESTION") void sendAnswer();
      else void advance();
    }, delay + 20);
    return () => { window.clearInterval(tick); window.clearTimeout(timer); };
  }, [attempt, clockOffset, sendAnswer, advance]);

  const question = attempt?.question;
  const deadline = attempt?.phase === "QUESTION" ? attempt.deadlineAt : attempt?.feedbackUntil;
  const remainingMs = deadline ? Math.max(0, Date.parse(deadline) - (now + clockOffset)) : 0;
  const seconds = Math.ceil(remainingMs / 1000);
  const returnUrl = attempt ? `/?course=${attempt.assignment.courseId}&tab=vocabulary` : "/";

  return <main className="vocab-play-page">
    <header className="vocab-play-header">
      <Link href={returnUrl}>← Vocabulary Check</Link>
      <strong>Vocabulary Check</strong>
      <span>{attempt?.status === "IN_PROGRESS" ? `Question ${attempt.questionIndex + 1} / ${attempt.questionCount}` : "Practice mode"}</span>
    </header>
    {message && <div className="vocab-play-alert" role="alert">{message} {session && <button type="button" onClick={() => void start(session)}>Retry connection</button>}</div>}
    {!attempt ? <div className="vocab-play-loading">Loading your check…</div> : attempt.status === "COMPLETED" ?
      <section className="vocab-finish">
        <span className="vocab-finish-icon">★</span><p>Practice complete</p><h1>{attempt.assignment.title}</h1>
        <strong>{attempt.score} / {attempt.questionCount} correct</strong>
        {attempt.best && <span>Personal best: {attempt.best.score}/{attempt.best.questionCount} ({attempt.best.percent}%)</span>}
        <Link href={`/vocabulary/${assignmentId}/history`}>Review completed checks</Link>
        <button type="button" disabled={busy} onClick={() => session && void start(session)}>Practice again ↻</button>
        <Link href={returnUrl}>Back to Vocabulary Check</Link>
      </section> : question && <>
        <div className="vocab-progress"><span style={{ width: `${((attempt.questionIndex + 1) / attempt.questionCount) * 100}%` }} /></div>
        <div className="vocab-timer-row" aria-live="off">
          <strong>{attempt.phase === "QUESTION" ? `${seconds}s to answer` : `Next question in ${seconds}s`}</strong>
          <div className="vocab-timer-track"><span style={{ width: `${Math.min(100, Math.max(0, remainingMs / (attempt.phase === "QUESTION" ? 8000 : 2000) * 100))}%` }} /></div>
        </div>
        <section className={`vocab-play-card ${question.imageAssetId ? "has-image" : ""}`}>
          <div className="vocab-question-side">
            <p className="vocab-overline">{attempt.assignment.title}</p><h1>{question.title}</h1>
            {attempt.assignment.instructions && <p className="vocab-instructions">{attempt.assignment.instructions}</p>}
            <div className="vocab-play-choices">{question.choices.map((choice, choiceIndex) => {
              const feedback = attempt.feedback;
              const state = feedback ? choice.id === feedback.correctChoiceId ? "correct" : choice.id === feedback.selectedChoiceId ? "incorrect" : "muted" : "";
              return <button type="button" key={choice.id} className={`vocab-play-choice ${state}`} disabled={busy || attempt.phase !== "QUESTION" || remainingMs <= 0} onClick={() => void sendAnswer(choice.id)}><span>{String.fromCharCode(65 + choiceIndex)}</span>{choice.text}{feedback && choice.id === feedback.correctChoiceId && <b>✓</b>}{feedback && choice.id === feedback.selectedChoiceId && !feedback.correct && <b>×</b>}</button>;
            })}</div>
            {attempt.feedback && <div className={`vocab-feedback ${attempt.feedback.correct ? "right" : "wrong"}`} role="status">
              <strong>{attempt.feedback.timedOut ? "Time's up!" : attempt.feedback.correct ? "Correct!" : "Not quite. The correct answer is highlighted above."}</strong>
              {attempt.feedback.explanation && <p>{attempt.feedback.explanation}</p>}
            </div>}
          </div>
          {question.imageAssetId && session && <div className="vocab-visual-side"><VocabularyImage key={`${question.id}:${question.imageAssetId}`} assetId={question.imageAssetId} token={session.token} alt={question.title} /></div>}
        </section>
      </>}
  </main>;
}
