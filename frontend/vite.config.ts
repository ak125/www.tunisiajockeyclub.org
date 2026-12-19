import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

const MODE = process.env.NODE_ENV;

export default defineConfig(({ isSsrBuild }) => ({
	resolve: {
		preserveSymlinks: true,
	},
	build: {
		cssMinify: MODE === 'production',
		// Cartes de source pour le serveur seulement (piles d'erreur lisibles dans
		// les journaux) ; côté navigateur, elles publieraient le code source.
		sourcemap: isSsrBuild === true,
		commonjsOptions: {
			include: [/frontend/, /backend/, /node_modules/],
		},
	},
	plugins: [
		// cjsInterop({
		// 	dependencies: ['remix-utils', 'is-ip', '@markdoc/markdoc'],
		// }),
		tsconfigPaths({}),
		reactRouter(),
	],
}));
