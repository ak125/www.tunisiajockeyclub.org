import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/global-auth.guard';
import { Roles } from '../auth/roles';
import { MonitoringService } from './monitoring.service';

@Roles('admin')
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  /** Vivacité : le processus répond. Utilisé par le HEALTHCHECK Docker. */
  @Public()
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /** Disponibilité : la base répond en moins de 2 s. Sinon 503. */
  @Public()
  @Get('ready')
  async ready() {
    const base = await this.monitoring.pingBase();
    if (!base.ok)
      throw new ServiceUnavailableException({ status: 'ko', base: 'ko' });
    return { status: 'ok', base: 'ok' };
  }

  /** État complet : processus, base, HTTP, indicateurs métier (admin). */
  @Get('etat')
  etat() {
    return this.monitoring.etat();
  }

  /**
   * Alertes en cours, recalculées à chaque appel (admin). À interroger par
   * une sonde externe : statut « critique » = intervention requise.
   */
  @Get('alertes')
  alertes() {
    return this.monitoring.alertes();
  }
}
