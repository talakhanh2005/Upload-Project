import nodemailer from "nodemailer";
import type { buildExerciseReport } from "./exercise-report.js";

type Report = ReturnType<typeof buildExerciseReport>;

export async function sendExerciseReportMail(input: {
  teacherEmail?: string;
  studentName: string;
  assignmentTitle: string;
  attemptNumber: number;
  report: Report;
}): Promise<"SENT" | "FAILED" | "NOT_CONFIGURED"> {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from || !input.teacherEmail) return "NOT_CONFIGURED";
  const port = Number(process.env.SMTP_PORT ?? 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return "FAILED";
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
      : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
  const lines = input.report.findings
    .filter((item) => item.issues.length)
    .map(
      (item) =>
        `Câu ${item.questionNumber} (${item.points}/${item.maxPoints} điểm) — ${item.prompt}\n${item.issues.map((issue) => `- ${issue}`).join("\n")}`,
    );
  try {
    await transporter.sendMail({
      from,
      to: input.teacherEmail,
      subject: `Báo cáo chấm bài chờ duyệt: ${input.studentName} — ${input.assignmentTitle}`,
      text: `Học sinh: ${input.studentName}\nBài: ${input.assignmentTitle}\nLần làm: ${input.attemptNumber}\nSố câu cần xem lại: ${input.report.incorrectCount}\n\n${lines.join("\n\n") || "Không phát hiện lỗi ở các câu chấm tự động."}\n\nNhận xét nháp: ${input.report.suggestedFeedback}\n\nVui lòng mở trang review để kiểm tra, sửa nhận xét và duyệt publish. Email này không công bố kết quả cho học sinh.`,
    });
    return "SENT";
  } catch {
    return "FAILED";
  } finally {
    transporter.close();
  }
}
