import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { SessionStore } from './session.store';

@Module({
  controllers: [ChatController],
  providers: [ChatService, SessionStore],
})
export class ChatModule {}