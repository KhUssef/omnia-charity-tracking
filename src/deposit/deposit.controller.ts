import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  ParseUUIDPipe,
} from '@nestjs/common';
import { DepositService } from './deposit.service';
import { CreateDepositDto } from './dto/create-deposit.dto';
import { UpdateDepositDto } from './dto/update-deposit.dto';
import { RecommendDepositDto } from './dto/recommend-deposit.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('deposits')
@Roles([UserRole.ADMIN, UserRole.EMPLOYEE])
export class DepositController {
  constructor(private readonly depositService: DepositService) {}

  @Roles([UserRole.ADMIN])
  @Post()
  create(@Body() dto: CreateDepositDto) {
    return this.depositService.create(dto);
  }

  @Get()
  findAll() {
    return this.depositService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.depositService.findOne(id);
  }

  @Get(':id/capacity')
  getCapacity(@Param('id', ParseUUIDPipe) id: string) {
    return this.depositService.getCapacityStatus(id);
  }

  @Roles([UserRole.ADMIN])
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepositDto,
  ) {
    return this.depositService.update(id, dto);
  }

  @Roles([UserRole.ADMIN])
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.depositService.remove(id);
  }

  @Post('recommend')
  async recommendDeposits(@Body() dto: RecommendDepositDto) {
    return this.depositService.recommendDeposits(dto);
  }
}
