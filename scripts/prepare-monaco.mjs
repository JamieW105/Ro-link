// Serve the pinned editor, language services and workers from the dashboard origin.
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const root = dirname(createRequire(import.meta.url).resolve('monaco-editor/package.json'));
cpSync(join(root, 'min/vs'), 'public/monaco/vs', { recursive: true });
cpSync(join(root, 'LICENSE'), 'public/monaco/LICENSE');

// Serve Luau only when a creator explicitly runs a test.
const luau = dirname(createRequire(import.meta.url).resolve('luau-web'));
cpSync(luau, 'public/luau', { recursive: true });
cpSync(join(luau, '../LICENSE'), 'public/luau/LICENSE');
