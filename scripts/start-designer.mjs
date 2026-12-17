import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {resolve, join, isAbsolute, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const backend=resolve(root,process.argv[2]??'../report-backend');
const project=join(backend,'tests','Report.Engine.Tests','Report.Engine.Tests.csproj');
const sql=process.env.REPORT_TEST_SQL??'';
// The fixture creates a temporary database and login. Do not let a connection
// string target a remote or company server. The .NET fixture checks parsed DataSource too.
const servers=[...sql.matchAll(/(?:^|;)\s*(?:server|data source|address|addr|network address)\s*=\s*([^;]+)/gi)];
if(servers.length!==1||!/^(?:tcp:)?(?:localhost|127\.0\.0\.1|\.|\(local\))(?:\\[A-Za-z0-9_]+|,\d+)?$/i.test(servers[0][1].trim())){
  console.error('Set REPORT_TEST_SQL to an isolated local SQL Server connection (Server=localhost or 127.0.0.1). Never use production.');
  process.exit(2);
}
if(process.env.CI==='true'||!existsSync(project)){
  console.error('This command requires a local report-backend checkout and must not run in CI.');
  process.exit(2);
}
const cli=join(root,'node_modules','@angular','cli','bin','ng.js');
if(!existsSync(cli)){console.error('Run npm ci first.');process.exit(2);}
const work=mkdtempSync(join(tmpdir(),'report-designer-'));
const ready=join(work,'ready.json'),done=join(work,'done');
const bundle=process.env.REPORT_PDF_BUNDLE_ROOT??'';
const native=!!bundle&&isAbsolute(bundle)&&existsSync(join(bundle,'pdf-bundle.json'));
const tools=native&&['REPORT_TEST_PDFUNITE','REPORT_TEST_PDFINFO'].every(k=>{
  const p=process.env[k]??'';return isAbsolute(p)&&existsSync(p);
});
const env={...process.env,
  REPORT_BINDING_BROWSER_MANUAL:'true',
  REPORT_BINDING_BROWSER_READY_FILE:ready,REPORT_BINDING_BROWSER_DONE_FILE:done,
  REPORT_BINDING_BROWSER_EXTENDED:'true',REPORT_BINDING_BROWSER_LAYOUTS:'true',
  REPORT_BINDING_BROWSER_PIVOT:'true',REPORT_BINDING_BROWSER_PRINT:String(native),
  REPORT_BINDING_BROWSER_EXPORTS:String(tools),REPORT_BINDING_BROWSER_PIVOT_EXPORT:String(tools),
  REPORT_BINDING_BROWSER_EXPORT_LOAD:'false',REPORT_BINDING_BROWSER_EXPORT_CONCURRENT:'false'
};

let backendProcess, frontendProcess, sessionServer;
let closing=false, backendEnded=false;
let backendExit=Promise.resolve(0), frontendExit=Promise.resolve(0);
const run=(command,args,options)=>spawn(command,args,{stdio:'inherit',...options});
const ended=(child,onEnd)=>new Promise(resolveExit=>{
  child.once('error',()=>{onEnd?.();resolveExit(1);});
  child.once('exit',code=>{onEnd?.();resolveExit(code??1);});
});
let shutdown;
function close(code=0){
  if(shutdown)return shutdown;
  closing=true;
  shutdown=(async()=>{
    if(frontendProcess&&!frontendProcess.killed)frontendProcess.kill();
    if(sessionServer)await new Promise(r=>sessionServer.close(()=>r()));
    if(backendProcess&&!backendEnded){
      // Signal the fixture's normal finally-based database/login cleanup.
      // If stopped during setup, let it reach the handshake and clean up.
      if(!existsSync(done))writeFileSync(done,'success\n');
      console.log('Stopping disposable SQL fixture; wait for its cleanup.');
      const result=await backendExit;
      if(result!==0&&code===0)code=result;
    }
    await frontendExit;
    rmSync(work,{recursive:true,force:true});
    process.exitCode=code;
  })();
  return shutdown;
}
process.once('SIGINT',()=>void close());
process.once('SIGTERM',()=>void close());
try{
  console.log('Preparing disposable SQL sample and real report engine. This can take several minutes.');
  console.log(native?'Native PDF preview requested.':'Native PDF tools not configured; data designer and Pivot are available.');
  backendProcess=run('dotnet',['test',project,'--configuration','Release','--filter',
    'FullyQualifiedName~CustomQueryMetadataTests.VerifiesSavedRevisionWithRestrictedLoginAndLiveMetadata'],{cwd:backend,env});
  backendExit=ended(backendProcess,()=>{backendEnded=true;});
  // The backend writes a complete atomic JSON file after all samples are ready.
  const deadline=Date.now()+15*60*1000;
  while(!existsSync(ready)&&!closing&&!backendEnded&&Date.now()<deadline)await delay(500);
  if(closing){await close();}
  else{
    if(backendEnded||!existsSync(ready))throw new Error('Sample preparation did not complete.');
    const data=JSON.parse(readFileSync(ready,'utf8'));
    if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(data.baseUrl)||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.catalogGuid)||
      !data.independent||!data.layout||!data.pivot)throw new Error('Backend checkout is missing the required designer fixture.');
    const token=tools?data.exports?.token:undefined;
    if(tools&&!token)throw new Error('Native export fixture was not provisioned.');
    if(token){
      const worker=await fetch(data.baseUrl+'/Report/IndependentExportJobsFixture/StartWorker',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});
      if(!worker.ok)throw new Error('Fixture export worker could not start.');
    }
    // Session metadata stays in memory; no token or database string is written
    // into the Angular source tree or the normal production configuration.
    const session={baseUrl:data.baseUrl,catalogGuid:data.catalogGuid,printEnabled:data.printEnabled===true,
      exportToken:token,pivotExport:!!token&&data.pivot?.exportBrowserEnabled===true};
    sessionServer=createServer((req,res)=>{
      if(req.method!=='GET'||req.url!=='/__designer_session'){res.writeHead(404).end();return;}
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(session));
    });
    await new Promise((ok,fail)=>{
      sessionServer.once('error',fail);sessionServer.listen(0,'127.0.0.1',ok);
    });
    const proxy=join(work,'proxy.json');
    writeFileSync(proxy,JSON.stringify({'/__designer_session':{target:'http://127.0.0.1:'+sessionServer.address().port,secure:false}}));
    console.log('Designer URL: http://127.0.0.1:9876 (no company login). Ctrl+C stops the session.');
    frontendProcess=run(process.execPath,[cli,'serve','--configuration','designer','--host','127.0.0.1',
      '--port','9876','--proxy-config',proxy],{cwd:root});
    frontendExit=ended(frontendProcess);
    const code=await Promise.race([backendExit,frontendExit]);
    await close(code);
  }
}catch(e){
  console.error(e instanceof Error?e.message:'Designer failed.');
  await close(1);
}
