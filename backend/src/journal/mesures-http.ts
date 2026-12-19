/**
 * Mesures HTTP en mémoire sur une fenêtre glissante (10 minutes par défaut).
 * Alimentées par le middleware de corrélation ; lues par la supervision.
 * Rien n'est inventé : sans trafic, les compteurs sont à zéro.
 */
interface Echantillon {
  t: number;
  statut: number;
  dureeMs: number;
}

export interface ResumeHttp {
  fenetreMinutes: number;
  requetes: number;
  erreurs5xx: number;
  tauxErreurPct: number;
  p95Ms: number | null;
}

export class MesuresHttp {
  private echantillons: Echantillon[] = [];

  constructor(
    private readonly fenetreMs = 10 * 60 * 1000,
    private readonly maintenant: () => number = Date.now,
  ) {}

  enregistrer(statut: number, dureeMs: number) {
    const t = this.maintenant();
    this.echantillons.push({ t, statut, dureeMs });
    this.purger(t);
  }

  resume(): ResumeHttp {
    this.purger(this.maintenant());
    const n = this.echantillons.length;
    const erreurs = this.echantillons.filter((e) => e.statut >= 500).length;
    const durees = this.echantillons
      .map((e) => e.dureeMs)
      .sort((a, b) => a - b);
    const p95 = n
      ? (durees[Math.min(n - 1, Math.ceil(n * 0.95) - 1)] ?? null)
      : null;
    return {
      fenetreMinutes: Math.round(this.fenetreMs / 60000),
      requetes: n,
      erreurs5xx: erreurs,
      tauxErreurPct: n ? Math.round((erreurs / n) * 1000) / 10 : 0,
      p95Ms: p95 === null ? null : Math.round(p95),
    };
  }

  private purger(t: number) {
    const limite = t - this.fenetreMs;
    let i = 0;
    while (
      i < this.echantillons.length &&
      (this.echantillons[i]?.t ?? 0) < limite
    )
      i++;
    if (i) this.echantillons.splice(0, i);
    // Borne mémoire : au plus 50 000 échantillons.
    if (this.echantillons.length > 50_000)
      this.echantillons.splice(0, this.echantillons.length - 50_000);
  }
}

export const mesuresHttp = new MesuresHttp();
