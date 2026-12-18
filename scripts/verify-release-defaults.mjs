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
for (const path of ['src/environments/environment.ts','src/environments/environment.Mapna.ts',
    'src/environments/environment.Local.ts','src/environments/environment.Designer.ts']) {
    const source = read(path);
    for (const flag of flags)
        assert.doesNotMatch(source, new RegExp('^\\s*'+flag+'\\s*:', 'm'),path+': obsolete manual feature flag '+flag);
}
const features=read('src/environments/report-ui-features.ts');
assert.match(features,/const realApplication = !mockIdentityEnabled \|\| localIdentityEnabled;/);
for(const flag of flags)
    assert.match(features,new RegExp('^\\s*'+flag+'\\s*:\\s*realApplication,','m'));
console.log('Release defaults verified: product features enabled, mock Identity remains isolated.');
assert.match(read('src/environments/local-identity.ts'), /^export const localIdentityEnabled\s*:\s*boolean\s*=\s*false;$/m);
assert.deepEqual(configs.local.fileReplacements, [
    {replace:'src/environments/environment.ts',with:'src/environments/environment.Local.ts'},
    {replace:'src/environments/mock-identity.ts',with:'src/environments/mock-identity.enabled.ts'},
    {replace:'src/environments/local-identity.ts',with:'src/environments/local-identity.enabled.ts'}
]);
