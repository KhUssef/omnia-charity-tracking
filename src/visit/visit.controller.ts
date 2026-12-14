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
import { VisitService } from './visit.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { UpdateVisitDto } from './dto/update-visit.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('visit')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class VisitController {
  constructor(private readonly visitService: VisitService) {}

  @Roles([UserRole.ADMIN])
  @Post()
  create(@Body() createVisitDto: CreateVisitDto) {
    return this.visitService.create(createVisitDto);
  }

  @Get()
  findAll() {
    return this.visitService.findAll();
  }

  @Get('active')
  findActive(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.visitService.findActive(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Get('upcoming')
  findUpcoming(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.visitService.findUpcoming(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Get('previous')
  findPrevious(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : undefined;
    return this.visitService.findPrevious(
      Number.isNaN(parsed) ? undefined : parsed,
    );
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.visitService.findOne(id);
  }

  @Roles([UserRole.ADMIN])
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateVisitDto: UpdateVisitDto,
  ) {
    return this.visitService.update(id, updateVisitDto);
  }

  @Roles([UserRole.ADMIN])
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.visitService.remove(id);
  }
}
