import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Schema as MongoSchema, Types } from "mongoose";

export type VocabularyChoice = { id: string; text: string };
export type VocabularyQuestion = {
  id: string;
  title: string;
  imageAssetId?: string;
  choices: VocabularyChoice[];
  correctChoiceId: string;
  explanation?: string;
};

@Schema({ timestamps: true, collection: "vocabulary_checks" })
export class VocabularyCheck {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    required: true,
    unique: true,
    index: true,
  })
  assignmentId: Types.ObjectId;
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] })
  draftQuestions: VocabularyQuestion[];
  @Prop({ type: [MongoSchema.Types.Mixed], default: [] })
  publishedQuestions: VocabularyQuestion[];
  @Prop({ default: 0 }) revision: number;
  @Prop({ default: 0 }) publishedRevision: number;
  @Prop() publishedAt?: Date;
}

export type VocabularyCheckDocument = HydratedDocument<VocabularyCheck>;
export const VocabularyCheckSchema =
  SchemaFactory.createForClass(VocabularyCheck);
