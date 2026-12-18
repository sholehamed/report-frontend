import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const workspace = JSON.parse(read('angular.json'));
const build = workspace.projects['sakai-ng'].architect.build;
assert.equal(build.defaultConfiguration, 'production');
const configs = build.configurations;
assert.deepEqual(configs.production.fileReplacements ?? [], []);
assert.deepEqual(configs.Mapnaproduction.fileReplacements, [{
    replace: 'src/environments/environment.ts',
    with: 'src/environments/environment.Mapna.ts'
}]);
assert.deepEqual(configs.mock.fileReplacements, [{
    replace: 'src/environments/mock-identity.ts',
    with: 'src/environments/mock-identity.enabled.ts'
}]);
assert.match(read('src/environments/mock-identity.ts'),
    /^export const mockIdentityEnabled\s*:\s*boolean\s*=\s*false;$/m);
assert.match(read('src/environments/mock-identity.enabled.ts'),
    /^export const mockIdentityEnabled\s*:\s*boolean\s*=\s*typeof location !== 'undefined' && \['localhost', '127\.0\.0\.1', '\[::1\]'\]\.includes\(location\.hostname\);$/m);

const flags = [
    'independentExportJobsEnabled', 'independentPivotPreviewEnabled',
    'independentExpressionEditorEnabled', 'independentVisualLayoutEnabled',
    'independentPivotExportEnabled', 'catalogConnectionsEnabled'
];
for (const path of ['src/environments/environment.ts','src/environments/environment.Mapna.ts']) {
    const source = read(path);
    for (const flag of flags) {
        const occurrences = [...source.matchAll(new RegExp('^\\s*'+flag+'\\s*:\\s*(true|false)\\s*,', 'gm'))];
        assert.equal(occurrences.length, 1, path + ': missing or duplicate flag ' + flag);
        assert.equal(occurrences[0][1], 'false', path + ': opt-in flag must remain disabled: ' + flag);
    }
}
console.log('Release defaults verified: mock identity isolated, optional features disabled.');
assert.match(read('src/environments/local-identity.ts'), /^export const localIdentityEnabled\s*:\s*boolean\s*=\s*false;$/m);
assert.deepEqual(configs.local.fileReplacements, [
    {replace:'src/environments/environment.ts',with:'src/environments/environment.Local.ts'},
    {replace:'src/environments/mock-identity.ts',with:'src/environments/mock-identity.enabled.ts'},
    {replace:'src/environments/local-identity.ts',with:'src/environments/local-identity.enabled.ts'}
]);

assert.match(read('src/environments/environment.Designer.ts'), /^\s*catalogConnectionsEnabled:\s*false,/m);
assert.match(read('src/environments/environment.Local.ts'), /^\s*catalogConnectionsEnabled:\s*true,/m);
