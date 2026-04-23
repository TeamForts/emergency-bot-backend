// src/chat/chat.service.ts
import { Injectable } from '@nestjs/common';
import { SessionStore, Session } from './session.store';
import { LogEntry, PendingRequest } from './chat.types';

const INSTRUCTIONS: Record<string, { question: string; buttons: string[] }[]> = {
  fire: [
    { question: 'Шаг 1: Немедленно сообщите руководителю. Готовы?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 2: Отключите электроэнергию и вентиляцию. Выполнено?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 3: Примените первичные средства пожаротушения. Получилось?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 4: Организуйте эвакуацию согласно плану. Начинаем?', buttons: ['Да'] },
  ],
  leak: [
    { question: 'Шаг 1: Остановите технологический процесс. Готовы?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 2: Перекройте запорную арматуру. Выполнено?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 3: Вызовите газоспасательную службу (104). Вызвали?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 4: Ограничьте доступ и ждите аварийную бригаду.', buttons: ['Ок'] },
  ],
  injury: [
    { question: 'Шаг 1: Оцените обстановку, исключите опасность. Безопасно?', buttons: ['Да', 'Нет'] },
    { question: 'Шаг 2: Окажите первую помощь пострадавшему.', buttons: ['Да'] },
    { question: 'Шаг 3: Вызовите скорую (103) и сообщите руководителю.', buttons: ['Выполнено'] },
  ],
  explosion: [
    { question: 'Шаг 1: Объявите эвакуацию всего персонала!', buttons: ['Начать'] },
    { question: 'Шаг 2: Отключите оборудование и источники огня.', buttons: ['Да'] },
    { question: 'Шаг 3: Покиньте опасную зону, укройтесь в защитном сооружении.', buttons: ['Принято'] },
    { question: 'Шаг 4: Сообщите в МЧС (101) и руководству.', buttons: ['Готово'] },
  ],
};

@Injectable()
export class ChatService {
  private logs: LogEntry[] = [];
  private pendingRequests: PendingRequest[] = [];

  constructor(private sessionStore: SessionStore) {}

  async processMessage(
    userId: number,
    role: string,
    message: string,
  ): Promise<{ reply: string; buttons?: string[] }> {
    const session = this.sessionStore.get(userId);
    const lowerMsg = message.toLowerCase();

    // Логируем, если это не технический опрос
    if (message !== '__check__') {
      this.addLog(userId, role, message, session?.incidentType);
    }

    // Команда сброса
    if (lowerMsg === 'стоп' || lowerMsg === 'отмена') {
      this.sessionStore.delete(userId);
      return { reply: 'Инструкция прервана. Чем ещё помочь?' };
    }

    // ***** ПЕРВЫМ ДЕЛОМ – ОТВЕТ ДИСПЕТЧЕРА *****
    if (session?.pendingReply) {
      const reply = session.pendingReply;
      session.pendingReply = undefined;
      session.pending = false;
      this.sessionStore.set(userId, session);
      return { reply, buttons: [] };
    }

    // Если пришёл технический опрос и ответа ещё нет – не спамим эскалацией
    if (message === '__check__') {
      if (session?.pending) {
        return { reply: 'Ожидайте ответа диспетчера…' };
      }
      // нет активного запроса – тихо завершаем опрос
      return { reply: '' };
    }

    // ***** АКТИВНАЯ ИНСТРУКЦИЯ *****
    if (session && session.incidentType !== 'idle') {
      return this.continueStep(userId, session, lowerMsg);
    }

    // ***** НОВЫЙ ИНЦИДЕНТ *****
    const type = this.detectIncidentType(lowerMsg);
    if (type) {
      const newSession: Session = {
        userId,
        incidentType: type,
        currentStep: 0,
      };
      this.sessionStore.set(userId, newSession);
      return this.getCurrentStepMessage(newSession);
    }

    // ***** ПЕРЕДАЧА ДИСПЕТЧЕРУ *****
    return this.escalateToDispatcher(userId, message);
  }

  // ----------------------------------------------------------
  private detectIncidentType(text: string): string | null {
    if (text.includes('пожар') || text.includes('горит')) return 'fire';
    if (text.includes('утечка') || text.includes('газ') || text.includes('разлив')) return 'leak';
    if (text.includes('травма') || text.includes('пострадал')) return 'injury';
    if (text.includes('взрыв')) return 'explosion';
    return null;
  }

  private getCurrentStepMessage(session: Session) {
    const script = INSTRUCTIONS[session.incidentType];
    const step = script?.[session.currentStep];
    if (!step) {
      this.sessionStore.delete(session.userId);
      return { reply: 'Все шаги выполнены. Следуйте плану эвакуации.', buttons: [] };
    }
    return { reply: step.question, buttons: step.buttons };
  }

  private continueStep(userId: number, session: Session, answer: string) {
    // Повторная проверка на случай, если pendingReply был добавлен во время шага
    if (session.pendingReply) {
      const reply = session.pendingReply;
      session.pendingReply = undefined;
      session.pending = false;
      this.sessionStore.set(userId, session);
      return { reply, buttons: [] };
    }

    const script = INSTRUCTIONS[session.incidentType];
    if (!script) {
      this.sessionStore.delete(userId);
      return { reply: 'Инструкция не найдена.' };
    }

    const currentItem = script[session.currentStep];
    if (!currentItem) {
      this.sessionStore.delete(userId);
      return { reply: 'Инструкция завершена.' };
    }

    if (currentItem.buttons.includes('Нет') && answer.toLowerCase() === 'нет') {
      return { reply: `Повторите попытку. ${currentItem.question}`, buttons: currentItem.buttons };
    }

    session.currentStep++;
    this.sessionStore.set(userId, session);
    return this.getCurrentStepMessage(session);
  }

  private addLog(userId: number, role: string, message: string, incidentType?: string) {
    this.logs.push({
      id: crypto.randomUUID(),
      userId,
      role,
      message,
      incidentType,
      timestamp: new Date(),
      resolved: false,
    });
  }

  private escalateToDispatcher(userId: number, message: string) {
    const session = this.sessionStore.get(userId) ?? {
      userId,
      incidentType: 'idle',
      currentStep: 0,
    };
    const pendingId = crypto.randomUUID();
    session.pending = true;
    session.pendingRequestId = pendingId;
    this.sessionStore.set(userId, session);

    this.pendingRequests.push({
      id: pendingId,
      userId,
      message,
      timestamp: new Date(),
    });

    return { reply: 'Передаю ваш вопрос диспетчеру. Пожалуйста, ожидайте.', buttons: [] };
  }

  // ---------- ДИСПЕТЧЕРСКИЕ МЕТОДЫ ----------
  getLogs(): LogEntry[] {
    return this.logs.slice(-50);
  }

  getPendingRequests(): PendingRequest[] {
    return this.pendingRequests.filter(p => {
      const session = this.sessionStore.get(p.userId);
      return session?.pending && session.pendingRequestId === p.id;
    });
  }

  async answerRequest(requestId: string, reply: string): Promise<boolean> {
    const request = this.pendingRequests.find(r => r.id === requestId);
    if (!request) return false;

    const log = this.logs.find(l => l.userId === request.userId && !l.resolved);
    if (log) log.resolved = true;

    this.pendingRequests = this.pendingRequests.filter(r => r.id !== requestId);

    const session = this.sessionStore.get(request.userId);
    if (session) {
      session.pending = false;
      session.pendingReply = reply;   // здесь ответ ждёт работника
      this.sessionStore.set(request.userId, session);
    }
    return true;
  }
}