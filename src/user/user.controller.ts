import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from './entities/user.entity';
import { ConnectedUser } from '../auth/decorators/user.decorator';
import type { JwtPayload } from '../auth/jwt-payload.interface';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // Admin creates an employee user
  @Roles([UserRole.ADMIN])
  @Post()
  createEmployee(@Body() createUserDto: CreateUserDto) {
    return this.userService.createEmployee(createUserDto);
  }

  @Get()
  @Roles([UserRole.ADMIN])
  findAll() {
    return this.userService.findAll();
  }

  // Get current authenticated user profile
  @Get('me')
  getMe(@ConnectedUser() user: JwtPayload) {
    return this.userService.getCurrentUserProfile(user.sub);
  }

  @Patch('me/password')
  changePassword(
    @ConnectedUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.userService.changePassword(
      user.sub,
      dto.oldPassword,
      dto.newPassword,
    );
  }
  @Roles([UserRole.EMPLOYEE])
  @Post('me/join-visit/:visitId')
  joinVisit(
    @ConnectedUser() user: JwtPayload,
    @Param('visitId', ParseUUIDPipe) visitId: string,
  ) {
    return this.userService.joinVisitForUser(user.sub, visitId);
  }

  // Admin assigns any user to a visit
  @Roles([UserRole.ADMIN])
  @Post(':userId/assign-visit/:visitId')
  assignUserToVisit(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('visitId', ParseUUIDPipe) visitId: string,
  ) {
    return this.userService.assignUserToVisit(userId, visitId);
  }

  // Current authenticated user joins a visit

  // Get employee usernames for autocomplete
  @Roles([UserRole.EMPLOYEE, UserRole.ADMIN])
  @Get('employees/usernames')
  getEmployeeUsernames(@Query('q') q?: string) {
    return this.userService.getEmployeeUsernames(q);
  }

  // Get current visit for the authenticated user
  @Roles([UserRole.EMPLOYEE])
  @Get('me/current-visit')
  getMyCurrentVisit(@ConnectedUser() user: JwtPayload) {
    return this.userService.getCurrentVisitForUser(user.sub);
  }
}
