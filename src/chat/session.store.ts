import { Injectable } from '@nestjs/common';

export interface Session {
  userId: number;
  incidentType: string;
  currentStep: number;
  pending?: boolean;
  pendingRequestId?: string;
  pendingReply?: string;
}
@Injectable()
export class SessionStore {
  // ключ – userId
  private sessions = new Map<number, Session>();

  get(userId: number): Session | undefined {
    return this.sessions.get(userId);
  }

  set(userId: number, session: Session) {
    this.sessions.set(userId, session);
  }

  delete(userId: number) {
    this.sessions.delete(userId);
  }
}