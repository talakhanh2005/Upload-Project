import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class VocabularyChoiceDto {
  @IsString() @MaxLength(80) id: string;
  @IsString() @MaxLength(300) text: string;
}

export class VocabularyQuestionDto {
  @IsString() @MaxLength(80) id: string;
  @IsString() @MaxLength(500) title: string;
  @IsOptional() @IsString() imageAssetId?: string;
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => VocabularyChoiceDto)
  choices: VocabularyChoiceDto[];
  @IsString() correctChoiceId: string;
  @IsOptional() @IsString() @MaxLength(1000) explanation?: string;
}

export class SaveVocabularyDto {
  @IsInt() @Min(0) expectedRevision: number;
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => VocabularyQuestionDto)
  questions: VocabularyQuestionDto[];
}

export class AnswerVocabularyDto {
  @IsString() questionId: string;
  @IsOptional() @IsString() choiceId?: string;
}

export class PreviewVocabularyMarkdownDto {
  @IsString() @MaxLength(1_048_576) content: string;
}
