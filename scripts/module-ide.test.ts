import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { importLegacyModule, buildModuleProjectPackage, normalizeModuleProjectPath, normalizeModuleScriptPath, validateModuleProject, type ModuleProjectFile, type ModuleProjectManifest } from '../lib/moduleIde';
import { MODULE_CATEGORIES, parseModuleCategory } from '../lib/moduleCategories';
import { validateBridgeEvent } from '../lib/moduleStudioBridge';
import { validateModuleUiTree } from '../lib/moduleUiSchema';
import { configBlock, generateConfig } from '../components/dashboard/ide/tools';
import { normalizeAddonModule, parseModuleConfigSchema } from '../lib/modules';
import { canRestoreApprovedModuleVersion, getModulePackageServerSource, getModuleVersionKey } from '../lib/moduleApprovedVersion';
import { getNewModuleScriptSource, isModuleIdeVisibleFile } from '../lib/moduleFileRules';
import { compareModuleVersions, isModuleVersionGreater, MODULE_VERSION_PATTERN, suggestNextModuleVersion } from '../lib/moduleVersions';

const manifest: ModuleProjectManifest = {
    formatVersion: 2,
    name: 'Regression Module',
    version: '1.2.3',
    description: 'Fixture',
    requiredRuntimeVersion: '2.2.0',
    entrypoints: { server: 'Server/Main.server', client: 'Client/Main.client' },
    capabilities: [],
    dependencies: {},
};

const files: ModuleProjectFile[] = [
    { id: '1', path: 'Server/Main.server', name: 'Main.server', kind: 'server_script', sourceCode: '', uiTree: null, revision: 2, createdAt: '', updatedAt: '' },
    { id: '2', path: 'Client/Main.client', name: 'Main.client', kind: 'client_script', sourceCode: '', uiTree: null, revision: 3, createdAt: '', updatedAt: '' },
    { id: '3', path: 'Shared/Main.module', name: 'Main.module', kind: 'shared_module', sourceCode: 'local module = {}\n\nreturn module\n', uiTree: null, revision: 1, createdAt: '', updatedAt: '' },
];

test('project paths reject traversal and preserve canonical project paths', () => {
    assert.equal(normalizeModuleProjectPath('Server/Main.server.luau'), 'Server/Main.server.luau');
    assert.equal(normalizeModuleProjectPath('../Server/Main.server.luau'), null);
    assert.equal(normalizeModuleProjectPath('Server//Main.server.luau'), null);
    assert.equal(normalizeModuleProjectPath('/Server/Main.server.luau'), null);
});

test('script paths use Roblox-style suffixes without .luau', () => {
    assert.equal(normalizeModuleScriptPath('Server/Main.server.luau', 'server_script'), 'Server/Main.server');
    assert.equal(normalizeModuleScriptPath('Client/Main.luau', 'client_script'), 'Client/Main.client');
    assert.equal(normalizeModuleScriptPath('Shared/Helpers.module.luau', 'shared_module'), 'Shared/Helpers.module');
});

test('new scripts are empty except for the module starter', () => {
    assert.equal(getNewModuleScriptSource('server_script'), '');
    assert.equal(getNewModuleScriptSource('client_script'), '');
    assert.equal(getNewModuleScriptSource('shared_module'), 'local module = {}\n\nreturn module\n');
});

test('JSON metadata never appears as an IDE project file', () => {
    assert.equal(isModuleIdeVisibleFile({ kind: 'manifest', path: 'module.json' }), false);
    assert.equal(isModuleIdeVisibleFile({ kind: 'shared_module', path: 'Shared/config.json' }), false);
    assert.equal(isModuleIdeVisibleFile({ kind: 'shared_module', path: 'Shared/Config.module' }), true);
});

test('project validation detects missing entrypoints', () => {
    const problems = validateModuleProject({
        manifest: { ...manifest, entrypoints: { server: 'Server/Missing.server.luau' } },
        files,
    });
    assert.ok(problems.some((problem) => problem.code === 'missing_entrypoint'));
});

test('UI validation accepts serialized whitelisted instances and blocks scripts', () => {
    const valid = validateModuleUiTree({ className: 'ScreenGui', name: 'AdminGui', properties: { DisplayOrder: 5 }, attributes: {}, children: [{ className: 'Frame', name: 'Root', properties: { BackgroundColor3: { type: 'Color3', r: 0, g: 0.5, b: 1 } }, attributes: {}, children: [] }] }, 'UI/AdminGui');
    assert.equal(valid.length, 0);
    const invalid = validateModuleUiTree({ className: 'LocalScript', name: 'Injected', properties: {}, children: [] }, 'UI/Injected');
    assert.ok(invalid.some((problem) => problem.code === 'unsupported_ui_class'));
});

test('package hash and ordering are deterministic', () => {
    const base = {
        module: { id: 'module-id', slug: 'regression', name: 'Regression Module', version: '1.2.3' },
        project: { manifest, requiredRuntimeVersion: '2.2.0', revision: 9 },
        files,
    };
    const first = buildModuleProjectPackage(base as never);
    const second = buildModuleProjectPackage({ ...base, files: [...files].reverse() } as never);
    assert.equal(first.packageHash, second.packageHash);
    assert.deepEqual(first.packagePayload.files.map((file) => file.path), ['Client/Main.client', 'Server/Main.server', 'Shared/Main.module']);
    assert.equal('remotes' in first.packagePayload, false);
});

test('Studio bridge accepts known events and rejects unknown or oversized payloads', () => {
    assert.equal(validateBridgeEvent({ type: 'script.request', requestId: '1', payload: { instanceId: 'abc' } }).type, 'script.request');
    assert.throws(() => validateBridgeEvent({ type: 'database.secret', payload: {} }), /Unsupported Studio event type/);
    assert.throws(() => validateBridgeEvent({ type: 'sync.error', payload: { message: 'x'.repeat(513 * 1024) } }), /too large/);
});

test('module updates require a numerically greater version and allow leading-zero increments', () => {
    assert.equal(MODULE_VERSION_PATTERN.test('1.0.01'), true);
    assert.equal(isModuleVersionGreater('1.0.01', '1.0.0'), true);
    assert.equal(isModuleVersionGreater('1.0.1', '1.0.01'), false);
    assert.equal(isModuleVersionGreater('1.1.0', '1.0.999'), true);
    assert.equal(compareModuleVersions('2.0.0', '1.999.999'), 1);
    assert.equal(suggestNextModuleVersion('1.0.0'), '1.0.1');
});

test('marketplace visibility only restores an approved release package', () => {
    assert.equal(canRestoreApprovedModuleVersion({ status: 'DRAFT', publishedAt: '2026-08-01', reviewedAt: '2026-08-01' }), true);
    assert.equal(canRestoreApprovedModuleVersion({ status: 'PENDING_REVIEW', publishedAt: '2026-08-01', reviewedAt: '2026-08-01' }), false);
    assert.equal(canRestoreApprovedModuleVersion({ status: 'DRAFT', publishedAt: null, reviewedAt: null }), false);
    assert.notEqual(getModuleVersionKey('module-1', '1.0.0'), getModuleVersionKey('module-1', '1.1.0'));
    assert.equal(getModulePackageServerSource({
        entrypoints: { server: 'Server/Main.server.luau' },
        files: [
            { path: 'Server/Old.server.luau', sourceCode: 'return "old"' },
            { path: 'Server/Main.server.luau', sourceCode: 'return "approved"' },
        ],
    }), 'return "approved"');
});

test('the listing preserves IDE cover order', () => {
    const paths = ['a', 'b'].map(id => '123/' + id.repeat(8) + '-1111-1111-1111-111111111111.webp');
    assert.deepEqual(normalizeAddonModule({ cover_images: paths })?.coverImages, paths);
});

test('module deletion stays owner-scoped and requires an explicit UI confirmation', () => {
    const routeSource = readFileSync(new URL('../app/api/dashboard/modules/ide/[moduleId]/route.ts', import.meta.url), 'utf8');
    assert.match(routeSource, /export async function DELETE/);
    assert.match(routeSource, /\.delete\(\)[\s\S]*\.eq\('id', moduleId\)[\s\S]*\.eq\('author_discord_id', auth\.discordUserId\)/);

    const clientSource = readFileSync(new URL('../app/dashboard/modules/ide/ModuleIdeClient.tsx', import.meta.url), 'utf8');
    assert.match(clientSource, /role="alertdialog"/);
    assert.match(clientSource, /This cannot be undone\./);
    assert.match(clientSource, /method: 'DELETE'/);
});

test('module categories expose the creator choices and reject unknown values', () => {
    assert.deepEqual(MODULE_CATEGORIES, ['General', 'Moderation', 'Administration', 'Community', 'Utilities', 'Integrations']);
    assert.equal(parseModuleCategory('Moderation'), 'Moderation');
    assert.equal(parseModuleCategory('Unknown'), null);
});

test('IDE schema can be reapplied and enforces revision checks and service-only access', async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite();
    try {
        await db.exec(`
            CREATE ROLE anon;
            CREATE ROLE authenticated;
            CREATE ROLE service_role BYPASSRLS;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
            CREATE TABLE public.addon_modules (id uuid PRIMARY KEY, cover_images jsonb);
            CREATE TABLE public.studio_plugin_sessions (id uuid PRIMARY KEY);
        `);
        const sql = readFileSync(new URL('../supabase_schema_module_ide.sql', import.meta.url), 'utf8');
        await db.exec(sql);
        await db.exec(sql);
        const id = '12345678-1234-1234-1234-123456789012';
        await db.query('INSERT INTO addon_modules (id) VALUES ($1)', [id]);
        await db.exec('SET ROLE service_role');
        await db.query('INSERT INTO addon_module_projects (module_id) VALUES ($1)', [id]);
        const bump = () => db.query('SELECT bump_module_project_revision($1,1)::int AS revision', [id]);
        assert.deepEqual((await bump()).rows, [{revision:2}]);
        assert.deepEqual((await bump()).rows, [{revision:null}]);
        for (const role of ['anon', 'authenticated']) {
            await db.exec(`RESET ROLE; SET ROLE ${role}`);
            await assert.rejects(db.query('SELECT * FROM addon_module_files'), /permission denied/);
            await assert.rejects(bump(), /permission denied/);
            await assert.rejects(db.query('SELECT cleanup_module_studio_bridge()'), /permission denied/);
            await assert.rejects(db.query("SELECT nextval('module_studio_events_id_seq')"), /permission denied/);
        }
    } finally {
        await db.close();
    }
});

test('visual settings round-trip through the publishing parser and preserve manual code', () => {
    const fields = [
        { key: 'coins', type: 'integer', value: '250', label: 'Daily reward', description: 'Coins per claim' },
        { key: 'announce', type: 'bool', value: 'true', label: 'Notify', description: 'Send notification' },
        { key: 'message', type: 'string', value: 'Hello', label: 'Welcome', description: '' },
    ];
    const source = generateConfig(fields) + '\n\nreturn {}';
    assert.deepEqual(configBlock(source), { fields, rest: 'return {}' });
    const schema = parseModuleConfigSchema(source);
    assert.equal(schema.coins.defaultValue, 250);
    assert.equal(schema.announce.defaultValue, true);
    assert.equal(schema.message.defaultValue, 'Hello');
    assert.equal(configBlock('local CONFIG = {}'), null);
    assert.equal(configBlock(source.replace('Default = 250', 'Default = 100')), null);
});

test('legacy imports preserve source and use the creator CONFIG schema and version', () => {
    const source = readFileSync('scripts/RoLinkModuleFunctionTest.lua', 'utf8').replace('1.0.0', '2.3.4');
    const result = importLegacyModule(source);
    if ('error' in result) assert.fail(result.error);
    assert.equal(result.source, source);
    assert.equal(result.version, '2.3.4');
    assert.equal(result.configSchema?.Enable_CreateUI_Test.defaultValue, false);
    for (const invalid of [null, '  ', 'a'.repeat(250001), 'a\0b']) {
        assert.ok('error' in importLegacyModule(invalid));
    }
});
