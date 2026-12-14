import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FamilyService } from './family.service';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/user/entities/user.entity';
import { UpsertFamilyNeedsDto } from './dto/upsert-family-needs.dto';

@Controller('family')
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  @Post()
  create(@Body() createFamilyDto: CreateFamilyDto) {
    return this.familyService.create(createFamilyDto);
  }

  @Get()
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  findAll(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.familyService.findAll(
      search,
      page ? Number.parseInt(page, 10) : 1,
      limit ? Number.parseInt(limit, 10) : 50,
    );
  }

  @Get('search/by-lastname')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  searchByLastName(@Query('q') q: string) {
    return this.familyService.searchByLastName(q);
  }

  @Get('search/by-phone')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  searchByPhone(@Query('q') q: string) {
    return this.familyService.searchByPhone(q);
  }

  @Get(':id')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.familyService.findOne(id);
  }

  @Patch(':id')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateFamilyDto: UpdateFamilyDto,
  ) {
    return this.familyService.update(id, updateFamilyDto);
  }

  @Get(':id/needs')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  getNeeds(@Param('id', ParseUUIDPipe) id: string) {
    return this.familyService.getNeeds(id);
  }

  @Patch(':id/needs')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  upsertNeeds(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertFamilyNeedsDto,
  ) {
    return this.familyService.upsertNeeds(id, dto);
  }

  @Get(':id/aid-recommendation')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  recommendAid(@Param('id', ParseUUIDPipe) id: string) {
    return this.familyService.recommendAidDistribution(id);
  }

  @Get('needs/catalog/list')
  @Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
  getNeedCatalog() {
    return this.familyService.getNeedCatalog();
  }

  @Delete(':id')
  @Roles([UserRole.ADMIN])
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.familyService.remove(id);
  }
}
