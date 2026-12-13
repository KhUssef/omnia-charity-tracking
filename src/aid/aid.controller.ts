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
import { AidService } from './aid.service';
import { CreateAidDto } from './dto/create-aid.dto';
import { UpdateAidDto } from './dto/update-aid.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('aid')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class AidController {
  constructor(private readonly aidService: AidService) {}

  @Post()
  create(@Body() createAidDto: CreateAidDto) {
    return this.aidService.create(createAidDto);
  }

  @Get()
  findAll(@Query('search') search?: string) {
    return this.aidService.findAll(search);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.aidService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateAidDto: UpdateAidDto,
  ) {
    return this.aidService.update(id, updateAidDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.aidService.remove(id);
  }
}
