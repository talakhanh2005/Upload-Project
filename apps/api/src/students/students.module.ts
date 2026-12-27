import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AuthModule } from "../auth/auth.module.js";
import { Course, CourseSchema } from "../courses/course.schema.js";
import { Enrollment, EnrollmentSchema } from "../courses/enrollment.schema.js";
import { ExerciseAsset, ExerciseAssetSchema } from "../exercises/exercise-asset.schema.js";
import { ExerciseAttempt, ExerciseAttemptSchema } from "../exercises/exercise-attempt.schema.js";
import { Submission, SubmissionSchema } from "../submissions/submission.schema.js";
import { User, UserSchema } from "../users/user.schema.js";
import { StudentsController } from "./students.controller.js";
import { StudentsService } from "./students.service.js";
import { VocabularyAttempt, VocabularyAttemptSchema } from "../vocabulary/vocabulary-attempt.schema.js";

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Course.name, schema: CourseSchema },
      { name: Enrollment.name, schema: EnrollmentSchema },
      { name: Submission.name, schema: SubmissionSchema },
      { name: ExerciseAttempt.name, schema: ExerciseAttemptSchema },
      { name: ExerciseAsset.name, schema: ExerciseAssetSchema },
      { name: VocabularyAttempt.name, schema: VocabularyAttemptSchema },
    ]),
  ],
  controllers: [StudentsController],
  providers: [StudentsService],
})
export class StudentsModule {}
