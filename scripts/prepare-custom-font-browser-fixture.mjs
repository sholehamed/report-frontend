import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const work=mkdtempSync(join(tmpdir(),'report-font-browser-'));
try{
 const sha=value=>createHash('sha256').update(value).digest('hex');
 const sanitize=(style,name)=>{
  const input=execFileSync('fc-match',['-f','%{file}','DejaVu Sans:style='+style],{encoding:'utf8'}).trim();
  if(!input)throw new Error('Missing installed fixture font');
  const output=join(work,name+'.ttf');
  execFileSync('ots-sanitize',[input,output],{stdio:'inherit'});
  const bytes=readFileSync(output);
  if(bytes.length<48||!bytes.subarray(0,4).equals(Buffer.from([0,1,0,0])))throw new Error('Unexpected fixture face');
  return {hash:sha(bytes),base64:bytes.toString('base64')};
 };
 const regular=sanitize('Book','regular'),bold=sanitize('Bold','bold');
 if(regular.hash===bold.hash)throw new Error('Fixture faces must differ');
 const entries=[false,true].map(hasBold=>{
  const reference={familyId:'custom-'+'1'.repeat(32),versionId:sha('print-font-v1:'+regular.hash+':'+(hasBold?bold.hash:'none'))};
  return {descriptor:{reference,displayName:'فونت نمونه',builtIn:false,hasBold,regularSha256:regular.hash,boldSha256:hasBold?bold.hash:''},
   preview:{reference,regularFormat:'ttf',regularBase64:regular.base64,hasBold,
    boldFormat:hasBold?'ttf':null,boldBase64:hasBold?bold.base64:null}};
 });
 const path='src/app/Projects/Report/create-report/query-designer/custom-font-browser-fixture.ts';
 const template=readFileSync(path,'utf8');
 const marker='return null;';
 if(!template.includes(marker))throw new Error('Expected pristine fixture seam');
 writeFileSync(path,template.replace(marker,'return '+JSON.stringify({entries})+';'));
 console.log('Prepared two test-only custom font versions with real sanitized TTF faces.');
}finally{rmSync(work,{recursive:true,force:true});}
