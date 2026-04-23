import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

// Захардкоженные пользователи (работник и диспетчер)
const USERS = {
  worker1: { id: 1, role: 'worker' },
  dispatcher1: { id: 2, role: 'dispatcher' },
};

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  login(username: string, password: string) {
    const user = USERS[username];
    if (!user || password !== 'password') {  // простейшая проверка
      throw new Error('Неверные учётные данные');
    }
    const payload = { sub: user.id, role: user.role };
    return {
      access_token: this.jwtService.sign(payload),
      role: user.role,
    };
  }
}