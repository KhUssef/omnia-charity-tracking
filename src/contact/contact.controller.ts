import { Controller, Post, Body, Get, Patch, Param } from '@nestjs/common';
import { ContactService } from './contact.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';
import { Public } from '../auth/decorators/public.decorator';

@Controller('contact')
export class ContactController {
  constructor(private readonly service: ContactService) {}

  @Public()
  @Post()
  create(@Body() body: CreateContactDto) {
    return this.service.create(body);
  }

  @Get()
  @Roles([UserRole.ADMIN])
  findAll() {
    return this.service.findAll();
  }

  @Patch(':id/read')
  @Roles([UserRole.ADMIN])
  markAsRead(@Param('id') id: string) {
    return this.service.markAsRead(id);
  }
}
