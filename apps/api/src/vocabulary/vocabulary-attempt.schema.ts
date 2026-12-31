import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Schema as MongoSchema, Types } from "mongoose";
import type { VocabularyQuestion } from "./vocabulary.schema.js";

export type VocabularyResponse = {
  questionId: string;
  selectedChoiceId: string | null;
  timedOut: boolean;
  isCorrect: boolean;
};

@Schema({ timestamps: true, collection: "vocabulary_attempts" })
export class VocabularyAttempt {
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) assignmentId: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) courseId: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, required: true, index: true }) studentId: Types.ObjectId;
  @Prop({ type: [MongoSchema.Types.Mixed], required: true }) questions: VocabularyQuestion[];
  @Prop({ required: true }) publishedRevision: number;
  @Prop({ enum: ["IN_PROGRESS", "COMPLETED"], default: "IN_PROGRESS" }) status: "IN_PROGRESS" | "COMPLETED";
  @Prop({ enum: ["QUESTION", "FEEDBACK"], default: "QUESTION" }) phase: "QUESTION" | "FEEDBACK";
  @Prop({ default: 0 }) currentIndex: number;
  @Prop({ required: true }) questionStartedAt: Date;
  @Prop() feedbackUntil?: Date;
  @Prop() selectedChoiceId?: string;
  @Prop({ default: false }) timedOut: boolean;
  @Prop({ default: false }) isCorrect: boolean;
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] }) responses: VocabularyResponse[];
  @Prop({ default: 0 }) score: number;
  @Prop({ required: true }) questionCount: number;
  @Prop({ default: 0 }) revision: number;
  @Prop() completedAt?: Date;
}

export type VocabularyAttemptDocument = HydratedDocument<VocabularyAttempt>;
export const VocabularyAttemptSchema = SchemaFactory.createForClass(VocabularyAttempt);
VocabularyAttemptSchema.index({ assignmentId: 1, studentId: 1, status: 1 });
VocabularyAttemptSchema.index(
  { assignmentId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { status: "IN_PROGRESS" } },
);
