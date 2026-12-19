import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthApiController } from './auth-api.controller';
import { AuthService } from './auth.service';
import { CookieSerializer } from './cookie-serializer';

@Module({
  imports: [PassportModule.register({ session: true })],
  controllers: [AuthApiController],
  providers: [AuthService, CookieSerializer],
  exports: [AuthService],
})
export class AuthModule {}
