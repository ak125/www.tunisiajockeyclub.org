declare module '@fafa/frontend' {
	import type { RequestHandler } from 'express';
	export function getPublicDir(): string;
	export function getServerBuild(): Promise<unknown>;
	/** Serveur Vite en mode middleware (développement), null en production. */
	export function startDevServer(): Promise<{ middlewares: RequestHandler } | null>;
}
