#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {createInterface} from 'node:readline/promises';
import {templates} from '../src/presets.mjs';
import {aiFiles} from '../src/ai.mjs';
import {appFiles} from '../src/apps.mjs';
import {readManifest,applyFiles,safePath} from '../src/files.mjs';
const help=`create-agentic-app 0.2.0\n\ncreate-agentic-app [create] <name> --template <preset> [--install] [--git] [--figma] [--hono]\nagentic init [directory] --template <preset> [--figma] [--dry-run]\nagentic update [directory] [--add-client cursor] [--dry-run]\nagentic doctor [directory]\nagentic check [directory]\nagentic info [directory]\n\nPresets: ${templates.join(', ')}\nFlags: --clients antigravity,claude,codex,cursor (default all), --no-ci, --dry-run, --agents-only (alias init), --pm npm\n--hono adds Hono routes inside fullstack-web. --figma writes optional MCP configs.\nNo automatic installs, Git initialization, deploys or migrations unless explicitly requested.\nUpdate only refreshes unmodified managed AI files; it never overwrites application code or user-edited files.\n`;
function run(cmd,args,cwd){const r=spawnSync(cmd,args,{cwd,stdio:'inherit',shell:false});if(r.error)throw r.error;if(r.status!==0)throw Error(`${cmd} failed (exit ${r.status??'unknown'}).`);}
async function main(){
 const {values:v,positionals:p}=parseArgs({allowPositionals:true,options:{template:{type:'string',short:'t'},clients:{type:'string'},'add-client':{type:'string'},pm:{type:'string'},install:{type:'boolean'},git:{type:'boolean'},figma:{type:'boolean'},hono:{type:'boolean'},'no-ci':{type:'boolean'},'dry-run':{type:'boolean'},'agents-only':{type:'boolean'},help:{type:'boolean',short:'h'},version:{type:'boolean'}}});
 if(v.help){console.log(help);return;}if(v.version){console.log('0.2.0');return;}
 if(v.pm&&v.pm!=='npm')throw Error('This release supports npm only.');
 const commands=['create','init','update','doctor','check','info'];let command=commands.includes(p[0])?p.shift():'create';
 if(v['agents-only'])command='init';if(p.length>1)throw Error('Too many arguments.');let dir=p[0];let template=v.template;
 if(command==='create'&&(!dir||!template)&&process.stdin.isTTY){const rl=createInterface({input:process.stdin,output:process.stdout});try{if(!dir)dir=(await rl.question('Project name: ')).trim();if(!template){console.log(templates.map((t,i)=>`${i+1}. ${t}`).join('\n'));const ans=(await rl.question('Template [1]: ')).trim()||'1';template=templates[Number(ans)-1]||ans;}}finally{rl.close();}}
 if(command==='create'&&!dir)throw Error('Supply a project name. See --help.');
 const root=path.resolve(dir||'.');const exists=fs.existsSync(root);
 if(exists&&(!fs.lstatSync(root).isDirectory()||fs.lstatSync(root).isSymbolicLink()))throw Error('Target must be a real directory.');
 if(command!=='create'&&!exists)throw Error('Existing directory required.');
 const previous=exists?readManifest(root):null;
 if(command==='info'){console.log(JSON.stringify(previous||{status:'not initialized'},null,2));return;}
 if(command==='doctor'){
  console.log(`Node ${process.version}; target ${root}`);if(!previous)throw Error('No agentic manifest. Run init.');let missing=0;
  for(const rel of Object.keys(previous.managed||{}))if(!fs.existsSync(safePath(root,rel))){console.log('Missing: '+rel);missing++;}
  console.log(`${Object.keys(previous.managed||{}).length} tracked files; ${missing} missing. Client discovery, auth, dependencies and builds require separate validation.`);if(missing)process.exitCode=1;return;
 }
 if(command==='check'){if(!fs.existsSync(safePath(root,'package.json')))throw Error('No package.json');run('npm',['run','check'],root);return;}
 if(v['add-client']&&command!=='update')throw Error('--add-client is only supported by update.');
 if(command==='update'){
  if(!previous)throw Error('No manifest. Run init first.');if(v.template||v.clients||v.hono||v.figma)throw Error('Update uses recorded preset/options.');
  const extra=v['add-client']?v['add-client'].split(','):[];if(extra.some(c=>!['antigravity','claude','codex','cursor'].includes(c)))throw Error('Unknown AI client.');
  const options={...previous.options,clients:[...new Set([...(previous.options.clients||['antigravity','claude','codex']),...extra])]};const files=aiFiles(previous.template,options);const result=applyFiles(root,files,{previous,meta:{template:previous.template,options,mode:previous.mode},dry:v['dry-run'],update:true});report(result,v['dry-run']);return;
 }
 if(!templates.includes(template))throw Error('Choose --template '+templates.join(' | '));
 if(v.hono&&template!=='fullstack-web')throw Error('--hono only applies to fullstack-web.');
 const clients=(v.clients||'antigravity,claude,codex,cursor').split(',');if(clients.some(c=>!['antigravity','claude','codex','cursor'].includes(c)))throw Error('Unknown AI client.');
 const options={clients:[...new Set(clients)],hono:!!v.hono,figma:!!v.figma,ci:!v['no-ci']};
 if(command==='create'&&exists&&fs.readdirSync(root).length)throw Error('Target is not empty. Use agentic init for existing projects.');
 if(command==='init'&&previous)throw Error('Already initialized. Use agentic update.');
 if(command==='init'&&(v.install||v.git))throw Error('init does not install dependencies or initialize Git.');
 const name=path.basename(root);if(command==='create'&&!/^[a-z][a-z0-9-]{0,62}$/.test(name))throw Error('Use a lowercase project name starting with a letter, letters/numbers/hyphens only.');
 const files={...(command==='create'?appFiles(name,template,options):{}),...aiFiles(template,options)};
 const result=applyFiles(root,files,{meta:{template,options,mode:command},dry:v['dry-run']});report(result,v['dry-run']);
 if(!v['dry-run']&&command==='create'){
  if(v.install)run('npm',['install'],root);if(v.git)run('git',['init'],root);
  console.log(`\nNext: cd ${root}\n${v.install?'':'npm install\n'}npm run check\nOpen in your AI editor; fill docs/requirements.md.`);
 }
}
function report({changes,conflicts},dry){console.log(`${dry?'Would write':'Written'} ${changes.length} files.`);if(dry)for(const c of changes)console.log(`${c.action}: ${c.rel}`);if(conflicts.length){console.log('Preserved existing/modified files (manual merge required):\n'+conflicts.join('\n'));process.exitCode=2;}}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
