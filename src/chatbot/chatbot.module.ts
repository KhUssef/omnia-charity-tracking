import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';

@Module({
  imports: [ConfigModule, ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }])],
  controllers: [ChatbotController],
  providers: [ChatbotService],
})
export class ChatbotModule {}
