import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { CookieSerializer } from './cookie-serializer';

@Module({
  imports: [PassportModule.register({ session: true })],
  providers: [AuthService, CookieSerializer],
  exports: [AuthService],
})
export class AuthModule {}
