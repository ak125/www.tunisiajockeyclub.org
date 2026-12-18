import {
  Controller,
  Get,
  Param,
  Query,
  ParseIntPipe,
  ParseUUIDPipe,
  NotFoundException,
} from '@nestjs/common';
import { Public } from '../auth/global-auth.guard';
import { CoursesService } from './courses.service';
import {
  CourseData,
  CourseStats,
  PaginatedCoursesResponse,
  CourseDetails,
  ChiffresAccueil,
} from './courses.interfaces';

@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // ==========================================
  // ENDPOINTS PUBLICS - CONSULTATION
  // ==========================================

  @Get()
  @Public()
  async getAllCourses(
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('status') status?: string,
  ): Promise<PaginatedCoursesResponse> {
    return this.coursesService.getAllCourses(page || 1, limit || 20, status);
  }

  @Get('chiffres')
  @Public()
  async getChiffres(): Promise<ChiffresAccueil> {
    return this.coursesService.getChiffresAccueil();
  }

  @Get('stats')
  @Public()
  async getStats(): Promise<CourseStats> {
    return this.coursesService.getCoursesStats();
  }

  @Get('upcoming')
  @Public()
  async getUpcoming(
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<CourseData[]> {
    return this.coursesService.getUpcomingCourses(limit || 10);
  }

  @Get('recent-results')
  @Public()
  async getRecentResults(
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<CourseData[]> {
    return this.coursesService.getRecentResults(limit || 10);
  }

  @Get(':id')
  @Public()
  async getCourse(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CourseDetails> {
    const course = await this.coursesService.getCourseById(id);
    if (!course) {
      throw new NotFoundException('Course non trouvée');
    }
    return course;
  }
}
