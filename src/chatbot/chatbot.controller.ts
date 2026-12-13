import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ChatbotService } from './chatbot.service';
import { ChatDto } from './dto/chat.dto';
import { Public } from '../auth/decorators/public.decorator';

@Controller('chatbot')
@UseGuards(ThrottlerGuard)
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Public()
  @Post()
  chat(@Body() dto: ChatDto) {
    return this.chatbotService.chat(dto.message, dto.history);
  }
}
