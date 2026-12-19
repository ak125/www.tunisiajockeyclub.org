import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, type Role, type UtilisateurSession } from './roles';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Garde globale : toute route est privée sauf `@Public()`.
 * `@Roles(...)` restreint en plus au rôle (relu en base à chaque requête).
 */
@Injectable()
export class GlobalAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // La méthode l'emporte sur la classe : @Roles puis @Public de la méthode,
    // puis @Roles puis @Public de la classe ; sinon connexion requise.
    const lire = <T>(cle: string, cible: object) =>
      this.reflector.get<T | undefined>(cle, cible as never);
    const methode = context.getHandler();
    const classe = context.getClass();
    const roles =
      lire<Role[]>(ROLES_KEY, methode) ??
      (lire<boolean>(IS_PUBLIC_KEY, methode)
        ? undefined
        : lire<Role[]>(ROLES_KEY, classe));
    const estPublic =
      !roles &&
      (lire<boolean>(IS_PUBLIC_KEY, methode) ||
        lire<boolean>(IS_PUBLIC_KEY, classe));
    if (estPublic) return true;

    const user = context.switchToHttp().getRequest().user as
      UtilisateurSession | undefined;
    if (!user) throw new UnauthorizedException('Authentification requise');
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException('Droits insuffisants');
    }
    return true;
  }
}
