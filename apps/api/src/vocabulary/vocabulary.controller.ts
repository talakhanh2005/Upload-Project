import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.js";
import { JwtAuthGuard, Roles, RolesGuard } from "../auth/guards.js";
import { Role, type JwtPrincipal } from "../common/domain.js";
import { AnswerVocabularyDto, PreviewVocabularyMarkdownDto, SaveVocabularyDto } from "./vocabulary.dto.js";
import { VocabularyService } from "./vocabulary.service.js";

@Controller("assignments/:id/vocabulary")
@UseGuards(JwtAuthGuard, RolesGuard)
export class VocabularyController {
  constructor(private service: VocabularyService) {}

  @Get("draft")
  @Roles(Role.TEACHER, Role.ADMIN)
  draft(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.getDraft(id, user);
  }
  @Put("draft")
  @Roles(Role.TEACHER, Role.ADMIN)
  save(
    @Param("id") id: string,
    @Body() dto: SaveVocabularyDto,
    @CurrentUser() user: JwtPrincipal,
  ) {
    return this.service.saveDraft(id, dto, user);
  }
  @Post("publish")
  @Roles(Role.TEACHER, Role.ADMIN)
  publish(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.publish(id, user);
  }
  @Post("import-md/preview")
  @Roles(Role.TEACHER, Role.ADMIN)
  previewMarkdown(@Param("id") id: string, @Body() dto: PreviewVocabularyMarkdownDto, @CurrentUser() user: JwtPrincipal) {
    return this.service.previewMarkdown(id, dto.content, user);
  }
  @Get("attempts/completed")
  @Roles(Role.STUDENT)
  completed(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.completedAttempts(id, user);
  }
  @Get()
  @Roles(Role.STUDENT)
  play(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.play(id, user);
  }
  @Post("attempts")
  @Roles(Role.STUDENT)
  start(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.start(id, user);
  }
}

@Controller("vocabulary-attempts")
@UseGuards(JwtAuthGuard, RolesGuard)
export class VocabularyAttemptsController {
  constructor(private service: VocabularyService) {}

  @Get(":id") @Roles(Role.STUDENT)
  resume(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.resume(id, user);
  }
  @Get(":id/review") @Roles(Role.STUDENT)
  review(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.reviewAttempt(id, user);
  }
  @Post(":id/answer") @Roles(Role.STUDENT)
  answer(@Param("id") id: string, @Body() dto: AnswerVocabularyDto, @CurrentUser() user: JwtPrincipal) {
    return this.service.answerAttempt(id, dto, user);
  }
  @Post(":id/next") @Roles(Role.STUDENT)
  next(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.next(id, user);
  }
}

@Controller("courses/:courseId/vocabulary")
@UseGuards(JwtAuthGuard, RolesGuard)
export class VocabularyScoresController {
  constructor(private service: VocabularyService) {}
  @Get("best-scores") @Roles(Role.STUDENT)
  best(@Param("courseId") courseId: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.bestScoresForCourse(courseId, user);
  }
}
