import { Controller, Get, Post, Body } from '@nestjs/common';
import { SecurityService } from './security.service';
import { AuditService } from './audit.service';
import { Throttle } from '@nestjs/throttler';

@Controller('security')
export class SecurityController {
  constructor(
    private readonly securityService: SecurityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('headers')
  getSecurityHeaders() {
    return this.securityService.getSecurityHeaders();
  }

  @Post('validate-password')
  @Throttle({ ecriture: { limit: 10, ttl: 60000 } })
  validatePassword(@Body('password') password: string) {
    return this.securityService.validateStrongPassword(password);
  }

  @Post('sanitize')
  @Throttle({ ecriture: { limit: 50, ttl: 60000 } })
  sanitizeInput(@Body('input') input: string) {
    return {
      sanitized: this.securityService.sanitizeInput(input),
    };
  }

  @Get('health')
  async healthCheck() {
    await this.auditService.logSystemEvent('security_health_check', {
      component: 'SecurityController',
      status: 'success',
      message: 'Security module health check passed',
    });

    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      encryption: 'enabled',
      audit: 'enabled',
      rateLimit: 'enabled',
    };
  }
}
