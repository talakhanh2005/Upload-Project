"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import type { DragEvent } from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";
type Question = {
  id: string;
  type:
    | "MULTIPLE_CHOICE"
    | "FILL_BLANK"
    | "IMAGE_MATCH"
    | "SENTENCE_ORDER"
    | "READ_ALOUD"
    | "READING_CLOZE"
    | "READING_TRUE_FALSE";
  order: number;
  points: number;
  prompt?: string;
  content: Record<string, unknown>;
};
type AttemptPayload = {
  courseId: string;
  version: {
    id: string;
    sections: Array<{ id: string; title: string }>;
    questions: Question[];
  };
  attempt: {
    id: string;
    status: string;
    answers: Array<{ questionId: string; payload: Record<string, unknown> }>;
    presentation: Record<string, Record<string, string[]>>;
    revision: number;
    attemptNumber: number;
  };
};
type StudentSession = { token: string; studentName: string };

export default function ExercisePlayerPage() {
  const assignmentId = useParams<{ assignmentId: string }>().assignmentId;
  const router = useRouter();
  const [session, setSession] = useState<StudentSession | null>(null);
  const [data, setData] = useState<AttemptPayload | null>(null);
  const [answers, setAnswers] = useState<
    Record<string, Record<string, unknown>>
  >({});
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved">(
    "saved",
  );
  const [saveNonce, setSaveNonce] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const dirty = useRef(false);
  const saving = useRef(false);
  const audioUploadInFlight = useRef(false);
  const answersRef = useRef(answers);
  const revisionRef = useRef(revision);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    revisionRef.current = revision;
  }, [revision]);

  const jsonRequest = useCallback(
    async (path: string, token: string, init?: RequestInit) => {
      const response = await fetch(`${api}${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          ...init?.headers,
        },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(", ")
            : (body.message ?? "Request failed"),
        );
      return body;
    },
    [],
  );
  useEffect(() => {
    const raw = sessionStorage.getItem("studentSession");
    const timer = window.setTimeout(() => {
      if (!raw) {
        setMessage("Your student session has expired. Sign in again.");
        return;
      }
      const active = JSON.parse(raw) as StudentSession;
      setSession(active);
      void jsonRequest(
        `/assignments/${assignmentId}/exercise/attempts`,
        active.token,
        { method: "POST" },
      )
        .then((payload: AttemptPayload) => {
          setData(payload);
          setRevision(payload.attempt.revision);
          setAnswers(
            Object.fromEntries(
              payload.attempt.answers.map((answer) => [
                answer.questionId,
                answer.payload,
              ]),
            ),
          );
          setSubmitted(payload.attempt.status === "SUBMITTED");
        })
        .catch((error) =>
          setMessage(
            error instanceof Error ? error.message : "Could not open exercise",
          ),
        );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [assignmentId, jsonRequest]);

  const save = useCallback(async () => {
    while (saving.current || audioUploadInFlight.current)
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (!session || !data || submitted) return false;
    if (!dirty.current) return true;
    saving.current = true;
    const snapshot = JSON.stringify(answersRef.current);
    let retry = false;
    setSaveState("saving");
    try {
      const result = (await jsonRequest(
        `/exercise-attempts/${data.attempt.id}/answers`,
        session.token,
        {
          method: "PATCH",
          body: JSON.stringify({
            expectedRevision: revisionRef.current,
            answers: Object.entries(answersRef.current).map(
              ([questionId, payload]) => ({ questionId, payload }),
            ),
          }),
        },
      )) as { revision: number };
      setRevision(result.revision);
      revisionRef.current = result.revision;
      const unchanged = snapshot === JSON.stringify(answersRef.current);
      dirty.current = !unchanged;
      retry = !unchanged;
      setSaveState(unchanged ? "saved" : "unsaved");
      return true;
    } catch (error) {
      setSaveState("unsaved");
      setMessage(error instanceof Error ? error.message : "Autosave failed");
      return false;
    } finally {
      saving.current = false;
      if (retry) setSaveNonce((value) => value + 1);
    }
  }, [data, jsonRequest, session, submitted]);
  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => void save(), 1000);
    return () => window.clearTimeout(timer);
  }, [answers, save, saveNonce]);

  function answer(questionId: string, payload: Record<string, unknown>) {
    dirty.current = true;
    setSaveState("unsaved");
    const next = { ...answersRef.current, [questionId]: payload };
    answersRef.current = next;
    setAnswers(next);
  }
  async function submit() {
    if (!session || !data) return;
    const incomplete = data.version.questions.filter(
      (question) => !questionAnswered(question, answers[question.id]),
    ).length;
    const warning = incomplete
      ? `You still have ${incomplete} incomplete ${incomplete === 1 ? "activity" : "activities"}. Submit anyway?`
      : "Submit this attempt? You cannot change it afterwards.";
    if (!window.confirm(warning)) return;
    if (!(await save())) return;
    try {
      await jsonRequest(
        `/exercise-attempts/${data.attempt.id}/submit`,
        session.token,
        { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() } },
      );
      setSubmitted(true);
      router.replace(`/?course=${data.courseId}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Submit failed");
    }
  }
  async function uploadAudio(
    questionId: string,
    blob: Blob,
    durationSeconds: number,
  ) {
    if (!session || !data) return;
    if (!(await save()))
      throw new Error(
        "Please save your answers before uploading the recording.",
      );
    audioUploadInFlight.current = true;
    const savedSnapshot = JSON.stringify(answersRef.current);
    try {
      const form = new FormData();
      form.append("questionId", questionId);
      form.append("durationSeconds", String(durationSeconds));
      const extension = blob.type.includes("mp4")
        ? "m4a"
        : blob.type.includes("ogg")
          ? "ogg"
          : blob.type.includes("aac")
            ? "aac"
            : blob.type.includes("caf")
              ? "caf"
              : "webm";
      form.append("file", blob, `recording.${extension}`);
      const response = await fetch(
        `${api}/exercise-attempts/${data.attempt.id}/audio`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${session.token}` },
          body: form,
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          Array.isArray(result.message)
            ? result.message.join(", ")
            : (result.message ?? "Audio upload failed"),
        );
      const payload = { audioAssetId: result.assetId, durationSeconds };
      answersRef.current = { ...answersRef.current, [questionId]: payload };
      setAnswers(answersRef.current);
      dirty.current =
        JSON.stringify({ ...answersRef.current, [questionId]: undefined }) !==
        JSON.stringify({
          ...JSON.parse(savedSnapshot),
          [questionId]: undefined,
        });
      setRevision(result.revision);
      revisionRef.current = result.revision;
      setSaveState(dirty.current ? "unsaved" : "saved");
    } finally {
      audioUploadInFlight.current = false;
      if (dirty.current) setSaveNonce((value) => value + 1);
    }
  }

  if (!data)
    return (
      <main className="exercise-player">
        <Link href="/">← Courses</Link>
        <div className="loading-block">{message || "Opening exercise…"}</div>
      </main>
    );
  const completed = data.version.questions.filter((question) =>
    questionAnswered(question, answers[question.id]),
  ).length;
  return (
    <main className="exercise-player">
      <header className="player-header">
        <div>
          <Link className="quick-back" href={`/?course=${data.courseId}`}>
            ← Back to assignments
          </Link>
          <p className="kicker">
            Interactive exercise · attempt {data.attempt.attemptNumber}
          </p>
          <h1>Complete each activity</h1>
        </div>
        <div className={`save-state ${saveState}`}>
          {saveState === "saving"
            ? "Saving…"
            : saveState === "saved"
              ? "✓ Saved"
              : "Not saved"}
        </div>
      </header>
      <div className="progress-line">
        <span
          style={{
            width: `${data.version.questions.length ? (completed / data.version.questions.length) * 100 : 0}%`,
          }}
        />
      </div>
      {message && <div className="notice">{message}</div>}
      <section className="player-questions">
        {data.version.questions
          .sort((a, b) => a.order - b.order)
          .map((question, index) => (
            <QuestionCard
              key={question.id}
              token={session?.token ?? ""}
              question={question}
              number={index + 1}
              answer={answers[question.id] ?? {}}
              presentation={data.attempt.presentation[question.id] ?? {}}
              disabled={submitted}
              onAnswer={(payload) => answer(question.id, payload)}
              onAudio={(blob, duration) =>
                uploadAudio(question.id, blob, duration)
              }
            />
          ))}
      </section>
      <footer className="submit-bar">
        <div>
          <strong>
            {completed}/{data.version.questions.length} answered
          </strong>
          <span>
            {submitted
              ? "Your attempt has been submitted."
              : completed < data.version.questions.length
                ? "You may submit with unanswered questions."
                : "Ready to submit."}
          </span>
        </div>
        {!submitted ? (
          <button
            className="primary"
            disabled={saveState === "saving"}
            onClick={() => void submit()}
          >
            Submit exercise →
          </button>
        ) : null}
      </footer>
    </main>
  );
}

function QuestionCard({
  question,
  number,
  token,
  answer,
  presentation,
  disabled,
  onAnswer,
  onAudio,
}: {
  question: Question;
  number: number;
  token: string;
  answer: Record<string, unknown>;
  presentation: Record<string, string[]>;
  disabled: boolean;
  onAnswer: (payload: Record<string, unknown>) => void;
  onAudio: (blob: Blob, duration: number) => Promise<void>;
}) {
  const content = question.content;
  return (
    <article className="player-card">
      <header>
        <span>{String(number).padStart(2, "0")}</span>
        <div>
          <small>
            {question.type.replaceAll("_", " ")} · {question.points} point
            {question.points === 1 ? "" : "s"}
          </small>
          <h2>{question.prompt || "Complete this activity"}</h2>
        </div>
      </header>
      {question.type === "MULTIPLE_CHOICE" && (
        <div className="choice-list">
          {ordered(
            content.options as Array<{ id: string; text: string }>,
            presentation.optionIds,
          ).map((option) => (
            <label
              key={option.id}
              className={
                answer.selectedOptionId === option.id ? "selected" : ""
              }
            >
              <input
                disabled={disabled}
                type="radio"
                checked={answer.selectedOptionId === option.id}
                onChange={() => onAnswer({ selectedOptionId: option.id })}
              />
              {option.text}
            </label>
          ))}
        </div>
      )}
      {question.type === "FILL_BLANK" && (
        <FillBlank
          template={String(content.template ?? "")}
          values={(answer.blanks as Record<string, string>) ?? {}}
          disabled={disabled}
          onChange={(blanks) => onAnswer({ blanks })}
        />
      )}
      {question.type === "IMAGE_MATCH" && (
        <ImageMatch
          images={ordered(
            content.images as MatchImage[],
            presentation.imageIds,
          )}
          labels={ordered(
            content.labels as MatchLabel[],
            presentation.labelIds,
          )}
          matches={(answer.matches as Record<string, string>) ?? {}}
          token={token}
          disabled={disabled}
          onChange={(matches) => onAnswer({ matches })}
        />
      )}
      {question.type === "SENTENCE_ORDER" && (
        <OrderBlocks
          blocks={content.blocks as Array<{ id: string; text: string }>}
          order={presentation.blockIds ?? []}
          selected={(answer.selectedBlockIds as string[]) ?? []}
          disabled={disabled}
          onChange={(selectedBlockIds) => onAnswer({ selectedBlockIds })}
        />
      )}
      {question.type === "READ_ALOUD" && (
        <VoiceRecorder
          passage={String(content.passage ?? "")}
          maxSeconds={Number(content.maxDurationSeconds ?? 120)}
          uploaded={Boolean(answer.audioAssetId)}
          disabled={disabled}
          onUpload={onAudio}
        />
      )}
      {question.type === "READING_CLOZE" && (
        <ReadingCloze
          content={content}
          values={(answer.blanks as Record<string, string>) ?? {}}
          disabled={disabled}
          onChange={(blanks) => onAnswer({ blanks })}
        />
      )}
      {question.type === "READING_TRUE_FALSE" && (
        <ReadingTrueFalse
          content={content}
          values={(answer.statements as Record<string, boolean>) ?? {}}
          disabled={disabled}
          onChange={(statements) => onAnswer({ statements })}
        />
      )}
    </article>
  );
}
function ordered<T extends { id: string }>(
  items: T[] = [],
  ids: string[] = [],
) {
  const map = new Map(items.map((item) => [item.id, item]));
  return ids
    .map((id) => map.get(id))
    .filter((item): item is T => Boolean(item))
    .concat(items.filter((item) => !ids.includes(item.id)));
}
function questionAnswered(
  question: Question,
  answer?: Record<string, unknown>,
) {
  if (!answer) return false;
  if (question.type === "MULTIPLE_CHOICE")
    return (
      typeof answer.selectedOptionId === "string" &&
      answer.selectedOptionId.length > 0
    );
  if (question.type === "FILL_BLANK")
    return Object.values((answer.blanks as Record<string, string>) ?? {}).some(
      (value) => value.trim().length > 0,
    );
  if (question.type === "IMAGE_MATCH")
    return (
      Object.keys((answer.matches as Record<string, string>) ?? {}).length ===
      ((question.content.images as MatchImage[]) ?? []).length
    );
  if (question.type === "SENTENCE_ORDER")
    return ((answer.selectedBlockIds as string[]) ?? []).length > 0;
  if (question.type === "READING_CLOZE")
    return (
      Object.keys((answer.blanks as Record<string, string>) ?? {}).length ===
      ((question.content.blanks as Array<unknown>) ?? []).length
    );
  if (question.type === "READING_TRUE_FALSE")
    return (
      Object.keys((answer.statements as Record<string, boolean>) ?? {})
        .length ===
      ((question.content.statements as Array<unknown>) ?? []).length
    );
  return (
    typeof answer.audioAssetId === "string" && answer.audioAssetId.length > 0
  );
}
function PrivateImage({
  assetId,
  alt,
  token,
}: {
  assetId: string;
  alt: string;
  token: string;
}) {
  const [source, setSource] = useState("");
  useEffect(() => {
    let objectUrl = "";
    let active = true;
    void fetch(`${api}/exercise-assets/${assetId}/content`, {
      headers: { authorization: `Bearer ${token}` },
    })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.blob();
      })
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setSource(objectUrl);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetId, token]);
  return source ? (
    <Image
      unoptimized
      width={640}
      height={480}
      className="private-exercise-image"
      src={source}
      alt={alt}
    />
  ) : (
    <div className="image-placeholder">
      <span>LOADING IMAGE</span>
      <small>{alt}</small>
    </div>
  );
}
type MatchImage = {
  id: string;
  imageAssetId?: string;
  imageKey?: string;
  altText?: string;
};
type MatchLabel = { id: string; text: string };
type MatchLine = {
  imageId: string;
  labelId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};
function ImageMatch({
  images,
  labels,
  matches,
  token,
  disabled,
  onChange,
}: {
  images: MatchImage[];
  labels: MatchLabel[];
  matches: Record<string, string>;
  token: string;
  disabled: boolean;
  onChange: (matches: Record<string, string>) => void;
}) {
  const [selectedImage, setSelectedImage] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("");
  const [draggedImage, setDraggedImage] = useState("");
  const [draggedLabel, setDraggedLabel] = useState("");
  const [lines, setLines] = useState<MatchLine[]>([]);
  const columnsRef = useRef<HTMLDivElement>(null);
  const imageRefs = useRef(new Map<string, HTMLButtonElement>());
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const imageForLabel = new Map(
    Object.entries(matches).map(([imageId, labelId]) => [labelId, imageId]),
  );
  const measureLines = useCallback(() => {
    const columns = columnsRef.current;
    if (!columns) return;
    const origin = columns.getBoundingClientRect();
    setLines(
      Object.entries(matches).flatMap(([imageId, labelId]) => {
        const image = imageRefs.current.get(imageId)?.getBoundingClientRect();
        const label = labelRefs.current.get(labelId)?.getBoundingClientRect();
        if (!image || !label) return [];
        return [
          {
            imageId,
            labelId,
            x1: image.right - origin.left,
            y1: image.top + image.height / 2 - origin.top,
            x2: label.left - origin.left - 7,
            y2: label.top + label.height / 2 - origin.top,
          },
        ];
      }),
    );
  }, [matches]);
  useLayoutEffect(() => {
    const frame = window.requestAnimationFrame(measureLines);
    const observer = new ResizeObserver(measureLines);
    if (columnsRef.current) observer.observe(columnsRef.current);
    window.addEventListener("resize", measureLines);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measureLines);
    };
  }, [measureLines]);
  function connect(imageId: string, labelId: string) {
    if (disabled) return;
    const next = Object.fromEntries(
      Object.entries(matches).filter(
        ([currentImage, currentLabel]) =>
          currentImage !== imageId && currentLabel !== labelId,
      ),
    );
    onChange({ ...next, [imageId]: labelId });
    setSelectedImage("");
    setSelectedLabel("");
    setDraggedImage("");
    setDraggedLabel("");
  }
  function chooseImage(imageId: string) {
    if (disabled) return;
    if (selectedLabel) connect(imageId, selectedLabel);
    else {
      setSelectedImage((current) => (current === imageId ? "" : imageId));
      setSelectedLabel("");
    }
  }
  function chooseLabel(labelId: string) {
    if (disabled) return;
    if (selectedImage) connect(selectedImage, labelId);
    else {
      setSelectedLabel((current) => (current === labelId ? "" : labelId));
      setSelectedImage("");
    }
  }
  function dropOnImage(event: DragEvent<HTMLElement>, imageId: string) {
    event.preventDefault();
    const value = event.dataTransfer.getData("text/plain");
    const labelId = value.startsWith("label:") ? value.slice(6) : draggedLabel;
    if (labelId) connect(imageId, labelId);
  }
  function dropOnLabel(event: DragEvent<HTMLElement>, labelId: string) {
    event.preventDefault();
    const value = event.dataTransfer.getData("text/plain");
    const imageId = value.startsWith("image:") ? value.slice(6) : draggedImage;
    if (imageId) connect(imageId, labelId);
  }
  return (
    <div className="match-activity">
      <div className="match-instructions">
        <span>↔</span>
        <p>
          <strong>Match each image with its meaning.</strong>
          <small>
            Drag either an image or a meaning to the other column, or tap one
            item in each column.
          </small>
        </p>
        <b>
          {Object.keys(matches).length}/{images.length} matched
        </b>
      </div>
      <div className="match-columns" ref={columnsRef}>
        <svg className="match-connectors" aria-hidden="true">
          {lines.map((line) => {
            const middle = (line.x1 + line.x2) / 2;
            return (
              <path
                key={`${line.imageId}-${line.labelId}`}
                d={`M ${line.x1} ${line.y1} C ${middle} ${line.y1}, ${middle} ${line.y2}, ${line.x2} ${line.y2}`}
              />
            );
          })}
        </svg>
        <section className="match-column image-column" aria-label="Images">
          <h3>
            <span>01</span> Images
          </h3>
          <div className="match-column-list">
            {images.map((image, index) => {
              const labelId = matches[image.id];
              const label = labels.find((item) => item.id === labelId);
              return (
                <div className="match-image-wrap" key={image.id}>
                  <button
                    ref={(node) => {
                      if (node) imageRefs.current.set(image.id, node);
                      else imageRefs.current.delete(image.id);
                    }}
                    type="button"
                    draggable={!disabled}
                    disabled={disabled}
                    aria-pressed={selectedImage === image.id}
                    aria-label={`Image ${index + 1}${label ? ` matched with ${label.text}` : ", not matched"}`}
                    className={`match-image-card ${selectedImage === image.id ? "active" : ""} ${label ? "matched" : ""} ${draggedLabel ? "drop-ready" : ""}`}
                    onClick={() => chooseImage(image.id)}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData(
                        "text/plain",
                        `image:${image.id}`,
                      );
                      setDraggedImage(image.id);
                    }}
                    onDragEnd={() => setDraggedImage("")}
                    onDragOver={(event) => {
                      if (!disabled) event.preventDefault();
                    }}
                    onDrop={(event) => dropOnImage(event, image.id)}
                  >
                    <span className="match-card-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {image.imageAssetId ? (
                      <PrivateImage
                        assetId={image.imageAssetId}
                        alt={image.altText || image.imageKey || image.id}
                        token={token}
                      />
                    ) : (
                      <span className="image-placeholder">
                        <span>IMAGE</span>
                        <small>
                          {image.altText || image.imageKey || image.id}
                        </small>
                      </span>
                    )}
                    <span className="match-card-status">
                      <span>{label?.text ?? "Drop meaning here"}</span>
                    </span>
                  </button>
                  {label && !disabled && (
                    <button
                      type="button"
                      className="match-remove"
                      aria-label={`Remove match for image ${index + 1}`}
                      onClick={() => {
                        const next = { ...matches };
                        delete next[image.id];
                        onChange(next);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <div className="match-divider" aria-hidden="true">
          <span>CONNECT</span>
        </div>
        <section className="match-column meaning-column" aria-label="Meanings">
          <h3>
            <span>02</span> Meanings
          </h3>
          <div className="match-column-list">
            {labels.map((label, index) => {
              const matchedImage = imageForLabel.get(label.id);
              return (
                <button
                  ref={(node) => {
                    if (node) labelRefs.current.set(label.id, node);
                    else labelRefs.current.delete(label.id);
                  }}
                  type="button"
                  key={label.id}
                  draggable={!disabled}
                  disabled={disabled}
                  aria-pressed={selectedLabel === label.id}
                  className={`match-label-card ${selectedLabel === label.id ? "active" : ""} ${matchedImage ? "matched" : ""} ${draggedImage ? "drop-ready" : ""}`}
                  onClick={() => chooseLabel(label.id)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData(
                      "text/plain",
                      `label:${label.id}`,
                    );
                    setDraggedLabel(label.id);
                  }}
                  onDragEnd={() => setDraggedLabel("")}
                  onDragOver={(event) => {
                    if (!disabled) event.preventDefault();
                  }}
                  onDrop={(event) => dropOnLabel(event, label.id)}
                >
                  <i>{String.fromCharCode(65 + index)}</i>
                  <span>{label.text}</span>
                  <b>{matchedImage ? "✓" : "⋮⋮"}</b>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
function FillBlank({
  template,
  values,
  disabled,
  onChange,
}: {
  template: string;
  values: Record<string, string>;
  disabled: boolean;
  onChange: (values: Record<string, string>) => void;
}) {
  return (
    <div className="fill-sentence">
      {template.split(/(\[\[[A-Za-z0-9_-]+\]\])/g).map((part, index) => {
        const match = part.match(/^\[\[([A-Za-z0-9_-]+)\]\]$/);
        return match ? (
          <input
            key={`${match[1]}-${index}`}
            disabled={disabled}
            aria-label={`Blank ${match[1]}`}
            value={values[match[1]] ?? ""}
            onChange={(event) =>
              onChange({ ...values, [match[1]]: event.target.value })
            }
          />
        ) : (
          <span key={index}>{part}</span>
        );
      })}
    </div>
  );
}
function ReadingCloze({
  content,
  values,
  disabled,
  onChange,
}: {
  content: Record<string, unknown>;
  values: Record<string, string>;
  disabled: boolean;
  onChange: (values: Record<string, string>) => void;
}) {
  const blanks =
    (content.blanks as Array<{
      id: string;
      options: Array<{ id: string; text: string }>;
    }>) ?? [];
  const byId = new Map(blanks.map((blank) => [blank.id, blank]));
  return (
    <div className="reading-activity">
      <div className="reading-heading">
        <h3>{String(content.title ?? "Reading")}</h3>
        <span>
          Answered {Object.keys(values).length}/{blanks.length}
        </span>
      </div>
      <div className="reading-passage reading-cloze-passage">
        {String(content.passage ?? "")
          .split(/(\[\[[A-Za-z0-9_-]+\]\])/g)
          .map((part, index) => {
            const match = part.match(/^\[\[([A-Za-z0-9_-]+)\]\]$/);
            if (!match) return <span key={index}>{part}</span>;
            const blank = byId.get(match[1]);
            const number = blanks.findIndex((item) => item.id === match[1]) + 1;
            return blank ? (
              <label
                className="reading-inline-blank"
                key={`${blank.id}-${index}`}
              >
                <span className="sr-only">Blank {number}</span>
                <select
                  disabled={disabled}
                  aria-label={`Blank ${number}`}
                  value={values[blank.id] ?? ""}
                  onChange={(event) =>
                    onChange({ ...values, [blank.id]: event.target.value })
                  }
                >
                  <option value="">({number}) Choose</option>
                  {blank.options.map((option) => (
                    <option value={option.id} key={option.id}>
                      {option.text}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="invalid-marker" key={index}>
                {part}
              </span>
            );
          })}
      </div>
    </div>
  );
}
function ReadingTrueFalse({
  content,
  values,
  disabled,
  onChange,
}: {
  content: Record<string, unknown>;
  values: Record<string, boolean>;
  disabled: boolean;
  onChange: (values: Record<string, boolean>) => void;
}) {
  const statements =
    (content.statements as Array<{ id: string; text: string }>) ?? [];
  return (
    <div className="reading-activity reading-tf">
      <div className="reading-heading">
        <h3>{String(content.title ?? "Reading")}</h3>
        <span>
          Answered {Object.keys(values).length}/{statements.length}
        </span>
      </div>
      <div className="reading-tf-grid">
        <div className="reading-passage">{String(content.passage ?? "")}</div>
        <ol className="tf-statements">
          {statements.map((statement) => (
            <li key={statement.id}>
              <p>{statement.text}</p>
              <div role="group" aria-label={`${statement.text}: True or False`}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={values[statement.id] === true}
                  className={values[statement.id] === true ? "selected" : ""}
                  onClick={() => onChange({ ...values, [statement.id]: true })}
                >
                  True
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={values[statement.id] === false}
                  className={values[statement.id] === false ? "selected" : ""}
                  onClick={() => onChange({ ...values, [statement.id]: false })}
                >
                  False
                </button>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
function OrderBlocks({
  blocks,
  order,
  selected,
  disabled,
  onChange,
}: {
  blocks: Array<{ id: string; text: string }>;
  order: string[];
  selected: string[];
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const available = order.filter((id) => !selected.includes(id));
  return (
    <div className="order-area">
      <div className="sentence-tray">
        {selected.map((id) => (
          <button
            disabled={disabled}
            key={id}
            onClick={() => onChange(selected.filter((item) => item !== id))}
          >
            {byId.get(id)?.text}
          </button>
        ))}
      </div>
      <div className="block-bank">
        {available.map((id) => (
          <button
            disabled={disabled}
            key={id}
            onClick={() => onChange([...selected, id])}
          >
            {byId.get(id)?.text}
          </button>
        ))}
        <button
          disabled={disabled || !selected.length}
          className="quiet-button"
          onClick={() => onChange([])}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

function VoiceRecorder({
  passage,
  maxSeconds,
  uploaded,
  disabled,
  onUpload,
}: {
  passage: string;
  maxSeconds: number;
  uploaded: boolean;
  disabled: boolean;
  onUpload: (blob: Blob, duration: number) => Promise<void>;
}) {
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
        (value) => MediaRecorder.isTypeSupported(value),
      );
      const next = new MediaRecorder(
        stream,
        type ? { mimeType: type } : undefined,
      );
      const chunks: BlobPart[] = [];
      const started = Date.now();
      next.ondataavailable = (event) =>
        event.data.size && chunks.push(event.data);
      next.onstop = () => {
        const seconds = Math.min((Date.now() - started) / 1000, maxSeconds);
        const recorded = new Blob(chunks, {
          type: next.mimeType || type || "audio/webm",
        });
        if (!recorded.size) {
          setMessage("The recording is empty. Please record again.");
          setRecorder(null);
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        setBlob(recorded);
        setDuration(seconds);
        setUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(recorded);
        });
        setRecorder(null);
        stream.getTracks().forEach((track) => track.stop());
      };
      setRecorder(next);
      setBlob(null);
      setMessage("");
      next.start(250);
      window.setTimeout(() => {
        if (next.state === "recording") next.stop();
      }, maxSeconds * 1000);
    } catch {
      setMessage(
        "Microphone permission is required. Check browser settings and try again.",
      );
    }
  }
  function stop() {
    if (recorder?.state === "recording") recorder.stop();
    setRecorder(null);
  }
  async function confirm() {
    if (!blob) return;
    if (duration < 3) {
      setMessage("Please record at least 3 seconds.");
      return;
    }
    setUploading(true);
    try {
      await onUpload(blob, duration);
      setMessage("Recording uploaded securely.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }
  return (
    <div className="voice-box">
      <blockquote>{passage}</blockquote>
      {url && <audio controls src={url} />}
      {message && <p>{message}</p>}
      <div>
        {recorder ? (
          <button disabled={disabled} onClick={stop}>
            ■ Stop
          </button>
        ) : (
          <button disabled={disabled} onClick={() => void start()}>
            ● {blob ? "Record again" : "Record"}
          </button>
        )}
        {blob && (
          <button
            disabled={disabled || uploading}
            onClick={() => void confirm()}
          >
            {uploading
              ? "Uploading…"
              : uploaded
                ? "Replace recording"
                : "Confirm recording"}
          </button>
        )}
      </div>
    </div>
  );
}
