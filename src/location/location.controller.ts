import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { LocationService } from './location.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { UpsertCityBoundaryDto } from './dto/upsert-city-boundary.dto';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('location')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Roles([UserRole.ADMIN])
  @Post()
  create(@Body() createLocationDto: CreateLocationDto) {
    return this.locationService.create(createLocationDto);
  }

  @Get()
  findAll() {
    return this.locationService.findAll();
  }

  @Public()
  @Get('boundaries')
  listBoundaries() {
    return this.locationService.listCityBoundaries();
  }

  @Public()
  @Get('boundaries/:city')
  getBoundary(@Param('city') city: string) {
    return this.locationService.getCityBoundary(city);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.locationService.findOne(+id);
  }

  @Roles([UserRole.ADMIN])
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateLocationDto: UpdateLocationDto,
  ) {
    return this.locationService.update(+id, updateLocationDto);
  }

  @Roles([UserRole.ADMIN])
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.locationService.remove(+id);
  }

  @Roles([UserRole.ADMIN])
  @Post('boundaries')
  upsertBoundary(@Body() dto: UpsertCityBoundaryDto) {
    return this.locationService.upsertCityBoundary(dto);
  }
}
