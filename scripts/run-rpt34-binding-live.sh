#!/usr/bin/env bash
set -euo pipefail
: "${REPORT_TEST_SQL:?Set REPORT_TEST_SQL to an isolated SQL Server test connection, never production}"
backend="$(cd "${1:?Usage: bash scripts/run-rpt34-binding-live.sh path-to-report-backend}" && pwd)"
cd "$(dirname "$0")/.."
fixture="src/app/Projects/Report/create-report/query-designer/rpt34-binding-live-fixture.ts"
work="$(mktemp -d)"
cp "$fixture" "$work/original.ts"
export REPORT_BINDING_BROWSER_READY_FILE="$work/ready.json"
export REPORT_BINDING_BROWSER_DONE_FILE="$work/done"
export REPORT_BINDING_BROWSER_EXTENDED=true
export REPORT_BINDING_BROWSER_LAYOUTS=true
export REPORT_BINDING_BROWSER_PIVOT=true
export REPORT_BINDING_BROWSER_PIVOT_EXPORT=true
unset REPORT_BINDING_BROWSER_EXPORT_LOAD
export REPORT_BINDING_BROWSER_PRINT=true
export REPORT_BINDING_BROWSER_EXPORTS=true
: "${REPORT_TEST_PDFUNITE:?Provision native pdfunite before live acceptance}"
: "${REPORT_TEST_PDFINFO:?Provision native pdfinfo before live acceptance}"
: "${REPORT_PDF_BUNDLE_ROOT:?Provision the reviewed offline PDF bundle before live acceptance}"
[[ -f "$REPORT_PDF_BUNDLE_ROOT/pdf-bundle.json" ]] || { echo "Missing PDF bundle manifest" >&2; exit 1; }
pid=""
cleanup(){
  local status=$?
  trap - EXIT
  if [[ -n "$pid" ]]; then
    if [[ -f "$REPORT_BINDING_BROWSER_READY_FILE" ]]; then
      if [[ ! -f "$REPORT_BINDING_BROWSER_DONE_FILE" ]]; then printf 'failure\n' > "$REPORT_BINDING_BROWSER_DONE_FILE"; fi
      # Fixture receives completion even on browser failure and deletes its own DB.
      wait "$pid" || status=1
    else
      if kill -0 "$pid" 2>/dev/null; then kill "$pid" 2>/dev/null || true; fi
      wait "$pid" || true
    fi
  fi
  cat "$work/backend.log" 2>/dev/null || true
  cp "$work/original.ts" "$fixture"
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
dotnet test "$backend/tests/Report.Engine.Tests/Report.Engine.Tests.csproj" --configuration Release \
  --filter 'FullyQualifiedName~CustomQueryMetadataTests.VerifiesSavedRevisionWithRestrictedLoginAndLiveMetadata' > "$work/backend.log" 2>&1 &
pid=$!
for ((i=0;i<900;i++)); do
  [[ -f "$REPORT_BINDING_BROWSER_READY_FILE" ]] && break
  kill -0 "$pid" 2>/dev/null || { echo "Backend fixture exited before readiness" >&2; exit 1; }
  sleep 1
done
[[ -f "$REPORT_BINDING_BROWSER_READY_FILE" ]] || { echo "Backend fixture readiness timed out" >&2; exit 1; }
node - "$REPORT_BINDING_BROWSER_READY_FILE" "$fixture" <<'NODE'
const fs=require('node:fs');
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(data.baseUrl)||!['catalogGuid','designGuid','profileGuid','queryGuid','revisionGuid','regionId','areaId','childId'].every(k=>/^[0-9a-f-]{36}$/i.test(data[k])))
 throw new Error('Invalid loopback fixture metadata');
const guid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
if(!Array.isArray(data.scalars)||data.scalars.length!==4||
 data.scalars.map(s=>s.type).sort().join(',')!=='boolean,datetime,decimal,text'||
 data.scalars.some(s=>!guid(s.designGuid)||!guid(s.tableSource?.tableGuid)||!guid(s.tableSource?.fieldGuid)||
 !guid(s.querySource?.queryGuid)||!guid(s.querySource?.revisionGuid)||s.querySource.valueOrdinal!==1||
 s.tableSource.type!==s.type||s.querySource.type!==s.type||!Array.isArray(s.values)||s.values.length<2||s.values.length>50||
 s.values.some(v=>typeof v!=='string')||new Set(s.values).size!==s.values.length||!s.values.includes(s.selected)||
 typeof s.search!=='string'||!s.search))
 throw new Error('Invalid extended scalar fixture metadata');
const table=s=>s&&guid(s.tableGuid)&&guid(s.fieldGuid)&&s.type==='integer';
const view=data.view,fk=data.foreignKeys;
if(!view||!guid(view.designGuid)||!table(view.tableSource)||!guid(view.tableSource.displayFieldGuid)||
 view.tableSource.displayFieldGuid===view.tableSource.fieldGuid||view.selected!=='105'||typeof view.label!=='string'||!view.label||
 typeof view.search!=='string'||!view.search||!fk||!table(fk.source)||fk.source.displayFieldGuid!=null||
 !guid(fk.emptyDesignGuid)||typeof fk.sourceLabel!=='string'||!fk.sourceLabel||typeof fk.valueLabel!=='string'||!fk.valueLabel||
 !Array.isArray(fk.cases)||fk.cases.length!==2||fk.cases.map(c=>c.kind).sort().join(',')!=='composition,query'||
 fk.cases.some(c=>!guid(c.designGuid)||c.selected!=='1'))
 throw new Error('Invalid extended View/FK fixture metadata');
const independent=data.independent;
if(!independent||!['cascadeReportGuid','cascadeDesignGuid','mixedReportGuid'].every(k=>guid(independent[k]))||
 independent.cascadeDesignGuid!==data.designGuid||independent.cascadeReportGuid===independent.mixedReportGuid||
 !['cascadeReportName','mixedReportName'].every(k=>typeof independent[k]==='string'&&independent[k].trim())||
 !Array.isArray(independent.mixedSources)||independent.mixedSources.length!==3||
 independent.mixedSources.map(s=>s.sourceKind).sort().join(',')!=='composition,composition,query'||
 independent.mixedSources.some(s=>!guid(s.designGuid)||typeof s.label!=='string'||!s.label.trim())||
 independent.first?.region!=='1'||independent.first?.area!=='5'||independent.first?.child!=='105'||
 independent.alternate?.region!=='2'||independent.alternate?.area!=='6'||independent.alternate?.child!=='100'||independent.deniedChild!=='900')
 throw new Error('Invalid independent browser fixture metadata');
if(data.printEnabled!==true)throw new Error('Required real print fixture was not enabled');
const layout=data.layout;
if(!layout||!['reportGuid','queryDatasetGuid','compositionDatasetGuid','sharedParameterId','rightParameterId'].every(k=>guid(layout[k]))||
 layout.queryDatasetGuid===layout.compositionDatasetGuid||layout.sharedParameterId===layout.rightParameterId||
 [independent.cascadeReportGuid,independent.mixedReportGuid].includes(layout.reportGuid)||
 typeof layout.reportName!=='string'||!layout.reportName.trim()||layout.sampleLimit!==100||layout.completeRowCount!==104||
 layout.decimalValue!=='12.34'||layout.completeSum!=='1283.36'||layout.visibleSum!=='1234'||
 layout.alternateRight!=='0.1'||layout.emptyShared!=='13')
 throw new Error('Invalid isolated layout browser fixture metadata');
const exportsFixture=data.exports;
const jwt=value=>typeof value==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
if(!exportsFixture||!['reportGuid','revisionGuid','cancelledId'].every(k=>guid(exportsFixture[k]))||
 [layout.reportGuid,independent.cascadeReportGuid,independent.mixedReportGuid].includes(exportsFixture.reportGuid)||
 !['token','otherToken','expiredToken'].every(k=>jwt(exportsFixture[k]))||
 new Set([exportsFixture.token,exportsFixture.otherToken,exportsFixture.expiredToken]).size!==3)
 throw new Error('Invalid isolated export browser fixture metadata');
const pivot=data.pivot;
if(!pivot||!['reportGuid','initialRevisionGuid','datasetGuid','sharedParameterId'].every(k=>guid(pivot[k]))||
 [layout.reportGuid,exportsFixture.reportGuid,independent.cascadeReportGuid,independent.mixedReportGuid].includes(pivot.reportGuid)||
 pivot.exportHttpVerified!==true||pivot.exportBrowserEnabled!==true||pivot.completeRowCount!==104||pivot.completeSum!=='1283.36'||pivot.decimalValue!=='12.34'||pivot.emptyShared!=='13')
 throw new Error('Invalid isolated pivot browser fixture metadata');
const expressions=data.expressions;
if(!expressions||!['reportGuid','initialRevisionGuid','datasetGuid','sharedParameterId','tableGuid'].every(k=>guid(expressions[k]))||
 [pivot.reportGuid,layout.reportGuid,exportsFixture.reportGuid,independent.cascadeReportGuid,independent.mixedReportGuid].includes(expressions.reportGuid)||
 expressions.httpVerified!==true||expressions.completeRowCount!==104||expressions.completeSum!=='1283.36'||
 expressions.decimalValue!=='12.34'||expressions.emptyShared!=='13'||expressions.sampleLimit!==100)
 throw new Error('Invalid isolated expression browser fixture metadata');
fs.writeFileSync(process.argv[3],'export const bindingFixture='+JSON.stringify(data)+';\n');
NODE
npx ng test --configuration=binding-live --watch=false --browsers=ChromeHeadless
printf 'success\n' > "$REPORT_BINDING_BROWSER_DONE_FILE"
wait "$pid"
pid=""
