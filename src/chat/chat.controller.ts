import { Controller, Post, Get, Body, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../auth/roles.decorator';
import { ChatService } from './chat.service';

@Controller('api/chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Post()
  async chat(@Request() req, @Body('message') message: string) {
    const userId = req.user.userId;
    const role = req.user.role;
    return this.chatService.processMessage(userId, role, message);
  }

  @Get('logs')
  @UseGuards(RolesGuard)
  @Role('dispatcher')
  getLogs() {
    return this.chatService.getLogs();
  }

  @Get('pending')
  @UseGuards(RolesGuard)
  @Role('dispatcher')
  getPending() {
    return this.chatService.getPendingRequests();
  }

  @Post('answer')
  @UseGuards(RolesGuard)
  @Role('dispatcher')
  async answerRequest(@Body() body: { requestId: string; reply: string }) {
    const success = await this.chatService.answerRequest(body.requestId, body.reply);
    return { success };
  }
}