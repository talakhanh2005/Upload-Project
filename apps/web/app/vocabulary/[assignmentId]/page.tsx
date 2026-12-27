"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { VocabularyImage } from "../../../lib/vocabulary-image";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";
type Question = {
  id: string;
  title: string;
  imageAssetId?: string;
  choices: { id: string; text: string }[];
};
type Check = {
  assignment: { title: string; instructions?: string };
  publishedRevision: number;
  questions: Question[];
};
type Feedback = {
  choiceId: string;
  correct: boolean;
  correctChoiceId: string;
  explanation: string;
};
type Session = { token: string };

async function request<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init?.body ? { "content-type": "application/json" } : {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join(", ")
        : data.message || "Request failed",
    );
  return data as T;
}

export default function VocabularyPlayer() {
  const assignmentId = useParams<{ assignmentId: string }>().assignmentId;
  const [session, setSession] = useState<Session | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [rightCount, setRightCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [finished, setFinished] = useState(false);
  const tried = useRef(new Set<string>());

  const load = useCallback(
    async (active: Session) => {
      try {
        const loaded = await request<Check>(
          `/assignments/${assignmentId}/vocabulary`,
          active.token,
        );
        setCheck(loaded);
        setIndex(0);
        setFeedback(null);
        setRightCount(0);
        setFinished(false);
        setMessage("");
        tried.current.clear();
      } catch (error) {
        setMessage((error as Error).message);
      }
    },
    [assignmentId],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const raw = sessionStorage.getItem("studentSession");
      if (!raw) {
        setMessage("Sign in with your student ID first.");
        return;
      }
      const active = JSON.parse(raw) as Session;
      setSession(active);
      void load(active);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const question = check?.questions[index];
  async function choose(choiceId: string) {
    if (!session || !check || !question || busy || feedback) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await request<Feedback>(
        `/assignments/${assignmentId}/vocabulary/answer`,
        session.token,
        {
          method: "POST",
          body: JSON.stringify({
            questionId: question.id,
            choiceId,
            publishedRevision: check.publishedRevision,
          }),
        },
      );
      setFeedback(result);
      if (result.correct && !tried.current.has(question.id))
        setRightCount((count) => count + 1);
      tried.current.add(question.id);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function next() {
    if (!check) return;
    if (index === check.questions.length - 1) setFinished(true);
    else {
      setIndex(index + 1);
      setFeedback(null);
      setMessage("");
    }
  }
  function retry() {
    setFeedback(null);
    setMessage("");
  }

  return (
    <main className="vocab-play-page">
      <header className="vocab-play-header">
        <Link href="/">← Assignments</Link>
        <strong>Vocabulary Check</strong>
        <span>
          {check && !finished
            ? `Question ${index + 1} / ${check.questions.length}`
            : "Practice mode"}
        </span>
      </header>
      {message && (
        <div className="vocab-play-alert" role="alert">
          {message}{" "}
          {session && (
            <button type="button" onClick={() => void load(session)}>
              Reload
            </button>
          )}
        </div>
      )}
      {!check ? (
        <div className="vocab-play-loading">Loading your check…</div>
      ) : finished ? (
        <section className="vocab-finish">
          <span className="vocab-finish-icon">★</span>
          <p>Practice complete</p>
          <h1>{check.assignment.title}</h1>
          <strong>
            {rightCount} of {check.questions.length} correct on the first try
          </strong>
          <span>You can practice as many times as you like.</span>
          <button type="button" onClick={() => session && void load(session)}>
            Practice again ↻
          </button>
          <Link href="/">Back to assignments</Link>
        </section>
      ) : (
        question && (
          <>
            <div className="vocab-progress">
              <span
                style={{
                  width: `${((index + 1) / check.questions.length) * 100}%`,
                }}
              />
            </div>
            <section
              className={`vocab-play-card ${question.imageAssetId ? "has-image" : ""}`}
            >
              <div className="vocab-question-side">
                <p className="vocab-overline">{check.assignment.title}</p>
                <h1>{question.title}</h1>
                {check.assignment.instructions && (
                  <p className="vocab-instructions">
                    {check.assignment.instructions}
                  </p>
                )}
                <div className="vocab-play-choices">
                  {question.choices.map((choice, choiceIndex) => {
                    const state = feedback
                      ? choice.id === feedback.correctChoiceId
                        ? "correct"
                        : choice.id === feedback.choiceId
                          ? "incorrect"
                          : "muted"
                      : "";
                    return (
                      <button
                        type="button"
                        key={choice.id}
                        className={`vocab-play-choice ${state}`}
                        disabled={busy || Boolean(feedback)}
                        onClick={() => void choose(choice.id)}
                      >
                        <span>{String.fromCharCode(65 + choiceIndex)}</span>
                        {choice.text}
                        {feedback && choice.id === feedback.correctChoiceId && (
                          <b>✓</b>
                        )}
                        {feedback &&
                          choice.id === feedback.choiceId &&
                          !feedback.correct && <b>×</b>}
                      </button>
                    );
                  })}
                </div>
                {feedback && (
                  <div
                    className={`vocab-feedback ${feedback.correct ? "right" : "wrong"}`}
                    role="status"
                  >
                    <strong>
                      {feedback.correct
                        ? "Correct!"
                        : "Not quite. The correct answer is highlighted above."}
                    </strong>
                    {feedback.explanation && <p>{feedback.explanation}</p>}
                    <div>
                      <button type="button" onClick={next}>
                        {index === check.questions.length - 1
                          ? "See results →"
                          : "Next question →"}
                      </button>
                      {!feedback.correct && (
                        <button
                          type="button"
                          className="vocab-try-again"
                          onClick={retry}
                        >
                          Try again
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {question.imageAssetId && session && (
                <div className="vocab-visual-side">
                  <VocabularyImage
                    key={`${question.id}:${question.imageAssetId}`}
                    assetId={question.imageAssetId}
                    token={session.token}
                    alt={question.title}
                  />
                </div>
              )}
            </section>
          </>
        )
      )}
    </main>
  );
}
