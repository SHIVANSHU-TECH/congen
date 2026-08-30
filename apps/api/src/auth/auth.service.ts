import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreditService } from '../credits/credit.service.js';
import { EnvService } from '../config/env.service.js';
import type { RegisterDto, LoginDto } from './dto/auth.dto.js';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const SCRYPT_KEYLEN = 64;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly credits: CreditService,
    private readonly env: EnvService,
  ) {}

  /** scrypt `salt:hash` (hex) — matches prisma/seed.ts exactly. */
  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
    return `${salt}:${hash}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(hash, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  }

  private sign(user: PublicUser): string {
    return this.jwt.sign({ sub: user.id, email: user.email });
  }

  async register(dto: RegisterDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name?.trim() || null,
        passwordHash: this.hashPassword(dto.password),
        creditBalance: { create: { balance: this.env.creditsSignupGrant } },
      },
    });

    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      name: user.name,
    };
    return { token: this.sign(publicUser), user: publicUser };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !this.verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      name: user.name,
    };
    return { token: this.sign(publicUser), user: publicUser };
  }

  async me(userId: string): Promise<{
    user: PublicUser;
    credits: { balance: number; reserved: number };
  }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User no longer exists');
    const credits = await this.credits.getBalance(userId);
    return {
      user: { id: user.id, email: user.email, name: user.name },
      credits,
    };
  }
}
