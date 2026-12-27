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
import { AnswerVocabularyDto, SaveVocabularyDto } from "./vocabulary.dto.js";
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
  @Get()
  @Roles(Role.STUDENT)
  play(@Param("id") id: string, @CurrentUser() user: JwtPrincipal) {
    return this.service.play(id, user);
  }
  @Post("answer")
  @Roles(Role.STUDENT)
  answer(
    @Param("id") id: string,
    @Body() dto: AnswerVocabularyDto,
    @CurrentUser() user: JwtPrincipal,
  ) {
    return this.service.answer(id, dto, user);
  }
}
