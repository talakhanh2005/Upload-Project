"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { VocabularyImage } from "../../../../lib/vocabulary-image";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";
type Choice = { id: string; text: string };
type Question = {
  id: string;
  title: string;
  imageAssetId?: string;
  choices: Choice[];
  correctChoiceId: string;
  explanation?: string;
};
type Draft = {
  courseId: string;
  revision: number;
  publishedRevision: number;
  questions: Question[];
};
type Session = { token: string; user: { id: string; name: string } };

async function request<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init?.body instanceof FormData
        ? {}
        : { "content-type": "application/json" }),
      ...init?.headers,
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

const newQuestion = (): Question => ({
  id: crypto.randomUUID(),
  title: "",
  correctChoiceId: "",
  explanation: "",
  choices: [
    { id: crypto.randomUUID(), text: "" },
    { id: crypto.randomUUID(), text: "" },
    { id: crypto.randomUUID(), text: "" },
    { id: crypto.randomUUID(), text: "" },
  ],
});

export default function VocabularyEditor() {
  const assignmentId = useParams<{ assignmentId: string }>().assignmentId;
  const [session, setSession] = useState<Session | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState("");
  const [dirty, setDirty] = useState(false);
  const [importPreview, setImportPreview] = useState<Question[] | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const raw = sessionStorage.getItem("teacherSession");
      if (!raw) {
        setMessage("Sign in to the teacher portal first.");
        return;
      }
      const active = JSON.parse(raw) as Session;
      setSession(active);
      void request<Draft>(
        `/assignments/${assignmentId}/vocabulary/draft`,
        active.token,
      )
        .then((loaded) => {
          setDraft(loaded);
          setQuestions(loaded.questions);
        })
        .catch((error) => setMessage(error.message));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [assignmentId]);

  function changeQuestion(id: string, update: Partial<Question>) {
    setQuestions((current) =>
      current.map((question) =>
        question.id === id ? { ...question, ...update } : question,
      ),
    );
    setDirty(true);
  }
  function changeChoice(question: Question, choiceId: string, text: string) {
    changeQuestion(question.id, {
      choices: question.choices.map((choice) =>
        choice.id === choiceId ? { ...choice, text } : choice,
      ),
    });
  }
  function moveQuestion(index: number, direction: -1 | 1) {
    const next = [...questions];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setQuestions(next);
    setDirty(true);
  }
  async function save(): Promise<Draft | null> {
    if (!session || !draft) return null;
    setBusy(true);
    setMessage("");
    try {
      const updated = await request<Draft>(
        `/assignments/${assignmentId}/vocabulary/draft`,
        session.token,
        {
          method: "PUT",
          body: JSON.stringify({ expectedRevision: draft.revision, questions }),
        },
      );
      setDraft(updated);
      setDirty(false);
      setMessage("Draft saved.");
      return updated;
    } catch (error) {
      setMessage((error as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    if (!session || !draft) return;
    setBusy(true);
    setMessage("");
    try {
      if (dirty || draft.revision === 0) {
        const updated = await request<Draft>(
          `/assignments/${assignmentId}/vocabulary/draft`,
          session.token,
          {
            method: "PUT",
            body: JSON.stringify({
              expectedRevision: draft.revision,
              questions,
            }),
          },
        );
        setDraft(updated);
        setDirty(false);
      }
      const result = await request<{ publishedRevision: number }>(
        `/assignments/${assignmentId}/vocabulary/publish`,
        session.token,
        { method: "POST" },
      );
      setDraft((current) =>
        current
          ? { ...current, publishedRevision: result.publishedRevision }
          : current,
      );
      setMessage("Published. Students can now practice this check.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function uploadImage(question: Question, file: File) {
    if (!session || !draft) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 15 * 1024 * 1024
    ) {
      setMessage("Choose a JPEG, PNG or WebP image up to 15 MB.");
      return;
    }
    setUploading(question.id);
    setMessage("");
    const form = new FormData();
    form.append("file", file);
    try {
      const asset = await request<{ _id?: string; id?: string }>(
        `/courses/${draft.courseId}/exercise-assets`,
        session.token,
        { method: "POST", body: form },
      );
      const assetId = asset._id ?? asset.id;
      if (!assetId) throw new Error("Image upload did not return an asset ID");
      changeQuestion(question.id, { imageAssetId: assetId });
      setMessage("Image added. Save the draft to keep it.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setUploading("");
    }
  }

  async function previewMarkdown(file: File) {
    if (!session || !file.name.toLowerCase().endsWith(".md") || file.size > 1024 * 1024) {
      setMessage("Choose a .md file up to 1 MiB.");
      return;
    }
    setImporting(true);
    setImportPreview(null);
    setMessage("");
    try {
      const result = await request<{ questions: Question[] }>(
        `/assignments/${assignmentId}/vocabulary/import-md/preview`,
        session.token,
        { method: "POST", body: JSON.stringify({ content: await file.text() }) },
      );
      if (questions.length + result.questions.length > 100) throw new Error("A draft can contain at most 100 questions. Remove some questions first.");
      setImportPreview(result.questions);
      setMessage(`Found ${result.questions.length} questions. Review the preview, then add them to the draft.`);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <main className="vocab-editor-page">
      <header className="vocab-editor-header">
        <Link href="/teacher">← Teacher portal</Link>
        <div>
          <p className="kicker">Vocabulary Check</p>
          <h1>Question builder</h1>
          <span>
            One question at a time · instant feedback · unlimited practice
          </span>
        </div>
        <div className="vocab-editor-actions">
          <button
            type="button"
            disabled={busy || !draft}
            onClick={() => void save()}
          >
            Save draft
          </button>
          <button
            type="button"
            className="vocab-publish"
            disabled={busy || !draft}
            onClick={() => void publish()}
          >
            Publish →
          </button>
        </div>
      </header>
      {message && (
        <div className="vocab-notice" role="status">
          {message}
        </div>
      )}
      {!draft ? (
        <p className="vocab-loading">Loading questions…</p>
      ) : (
        <div className="vocab-editor-layout">
          <aside className="vocab-editor-sidebar">
            <strong>
              {questions.length} question{questions.length === 1 ? "" : "s"}
            </strong>
            <span>
              {draft.publishedRevision
                ? `Published version ${draft.publishedRevision}`
                : "Not published yet"}
            </span>
            <p>
              Students see your published version. Changes to this draft go live
              when you publish again.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuestions((current) => [...current, newQuestion()]);
                setDirty(true);
              }}
            >
              ＋ Add question
            </button>
            <label className="vocab-md-upload">
              {importing ? "Reading Markdown…" : "＋ Add .md file"}
              <input type="file" accept=".md,text/markdown" disabled={importing || busy} onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void previewMarkdown(file);
                event.target.value = "";
              }} />
            </label>
            <p>Import a word–meaning table or ready-made questions. Preview before adding; then save and publish.</p>
            <details className="vocab-md-help"><summary>Markdown example</summary><pre>{`| Word | Meaning |
| --- | --- |
| bright | full of light |
| quiet | making little noise |

Or write questions:
## What does bright mean?
- [x] Full of light
- [ ] Very noisy
Explanation: Bright describes light.`}</pre></details>
          </aside>
          <div className="vocab-editor-questions">
            {importPreview && <section className="vocab-import-preview">
              <h2>Import preview · {importPreview.length} questions</h2>
              <ol>{importPreview.map((question) => <li key={question.id}>{question.title} <span>({question.choices.length} choices)</span></li>)}</ol>
              <div><button type="button" onClick={() => {
                if (questions.length + importPreview.length > 100) { setMessage("A draft can contain at most 100 questions."); return; }
                setQuestions((current) => [...current, ...importPreview]);
                setImportPreview(null);
                setDirty(true);
                setMessage("Questions added to the draft. Save when ready.");
              }}>Add to draft</button><button type="button" onClick={() => setImportPreview(null)}>Cancel</button></div>
            </section>}
            {questions.map((question, index) => (
              <section className="vocab-edit-card" key={question.id}>
                <div className="vocab-edit-card-top">
                  <strong>Question {index + 1}</strong>
                  <div>
                    <button
                      type="button"
                      aria-label={`Move question ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move question ${index + 1} down`}
                      disabled={index === questions.length - 1}
                      onClick={() => moveQuestion(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestions((current) =>
                          current.filter((item) => item.id !== question.id),
                        );
                        setDirty(true);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <label>
                  Question title
                  <textarea
                    value={question.title}
                    maxLength={500}
                    placeholder="What does this word mean?"
                    onChange={(event) =>
                      changeQuestion(question.id, { title: event.target.value })
                    }
                  />
                </label>
                <div className="vocab-image-editor">
                  <label className="vocab-image-upload">
                    {uploading === question.id
                      ? "Uploading…"
                      : question.imageAssetId
                        ? "Replace image"
                        : "＋ Add image"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading === question.id}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadImage(question, file);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {question.imageAssetId && session && (
                    <>
                      <VocabularyImage
                        key={question.imageAssetId}
                        assetId={question.imageAssetId}
                        token={session.token}
                        alt={`Question ${index + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          changeQuestion(question.id, {
                            imageAssetId: undefined,
                          })
                        }
                      >
                        Remove image
                      </button>
                    </>
                  )}
                </div>
                <div className="vocab-choice-label">
                  Answer choices <span>Select the correct answer</span>
                </div>
                <div className="vocab-choice-editor">
                  {question.choices.map((choice, choiceIndex) => (
                    <div className="vocab-choice-row" key={choice.id}>
                      <input
                        type="radio"
                        name={`correct-${question.id}`}
                        aria-label={`Choice ${choiceIndex + 1} is correct`}
                        checked={question.correctChoiceId === choice.id}
                        onChange={() =>
                          changeQuestion(question.id, {
                            correctChoiceId: choice.id,
                          })
                        }
                      />
                      <input
                        value={choice.text}
                        maxLength={300}
                        placeholder={`Choice ${choiceIndex + 1}`}
                        onChange={(event) =>
                          changeChoice(question, choice.id, event.target.value)
                        }
                      />
                      <button
                        type="button"
                        aria-label={`Remove choice ${choiceIndex + 1}`}
                        disabled={question.choices.length <= 2}
                        onClick={() =>
                          changeQuestion(question.id, {
                            choices: question.choices.filter(
                              (item) => item.id !== choice.id,
                            ),
                            correctChoiceId:
                              question.correctChoiceId === choice.id
                                ? ""
                                : question.correctChoiceId,
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="vocab-add-choice"
                  type="button"
                  disabled={question.choices.length >= 6}
                  onClick={() =>
                    changeQuestion(question.id, {
                      choices: [
                        ...question.choices,
                        { id: crypto.randomUUID(), text: "" },
                      ],
                    })
                  }
                >
                  ＋ Add choice
                </button>
                <label>
                  Explanation after answering (optional)
                  <textarea
                    value={question.explanation ?? ""}
                    maxLength={1000}
                    placeholder="Explain why the answer is correct…"
                    onChange={(event) =>
                      changeQuestion(question.id, {
                        explanation: event.target.value,
                      })
                    }
                  />
                </label>
              </section>
            ))}
            {!questions.length && (
              <div className="vocab-empty">
                <h2>Start with a question</h2>
                <p>
                  Add a title, two or more answers, and optionally an image and
                  explanation.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuestions([newQuestion()]);
                    setDirty(true);
                  }}
                >
                  ＋ Add question
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
