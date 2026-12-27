import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import {
  Assignment,
  AssignmentSchema,
} from "../assignments/assignment.schema.js";
import { AuthModule } from "../auth/auth.module.js";
import { Course, CourseSchema } from "../courses/course.schema.js";
import { Enrollment, EnrollmentSchema } from "../courses/enrollment.schema.js";
import {
  ExerciseAsset,
  ExerciseAssetSchema,
} from "../exercises/exercise-asset.schema.js";
import { VocabularyController } from "./vocabulary.controller.js";
import { VocabularyService } from "./vocabulary.service.js";
import { VocabularyCheck, VocabularyCheckSchema } from "./vocabulary.schema.js";

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Assignment.name, schema: AssignmentSchema },
      { name: Course.name, schema: CourseSchema },
      { name: Enrollment.name, schema: EnrollmentSchema },
      { name: ExerciseAsset.name, schema: ExerciseAssetSchema },
      { name: VocabularyCheck.name, schema: VocabularyCheckSchema },
    ]),
  ],
  controllers: [VocabularyController],
  providers: [VocabularyService],
})
export class VocabularyModule {}
