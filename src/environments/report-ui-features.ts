import {mockIdentityEnabled} from './mock-identity';
import {localIdentityEnabled} from './local-identity';

// Every feature is visible in the actual app, including the loopback real-DB
// profile. Only disposable mock/designer fixtures limit their own surfaces.
const realApplication = !mockIdentityEnabled || localIdentityEnabled;
export const reportUiFeatures = {
    catalogConnectionsEnabled: realApplication,
    independentExportJobsEnabled: realApplication,
    independentPivotPreviewEnabled: realApplication,
    independentExpressionEditorEnabled: realApplication,
    independentVisualLayoutEnabled: realApplication,
    independentPivotExportEnabled: realApplication,
};
