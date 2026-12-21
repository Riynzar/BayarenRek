import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Guard proteksi route yang wajib login pakai Passport JWT
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
