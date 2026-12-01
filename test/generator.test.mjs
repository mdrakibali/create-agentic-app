import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../bin/cli.mjs',import.meta.url));
function sandbox(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'agentic-test-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
function run(...args){return spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});}
for(const template of ['frontend-web','frontend-mobile','backend','fullstack-web'])test(`generate ${template}`,t=>{
 const root=path.join(sandbox(t),'demo');const result=run(root,'--template',template,...(template==='fullstack-web'?['--hono']:[]));assert.equal(result.status,0,result.stderr);const exists=f=>fs.existsSync(path.join(root,f));const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
 for(const f of ['AGENTS.md','CLAUDE.md','.agents/rules/engineering.md','.claude/agents/qa-engineer.md','.codex/agents/qa-engineer.toml','.agents/skills/testing/SKILL.md','.github/workflows/ci.yml','eslint.config.mjs','docs/implementation-plan.md'])assert.ok(exists(f),f);
 assert.equal(exists('.agents/skills/figma-to-web/SKILL.md'),template==='frontend-web'||template==='fullstack-web');assert.equal(exists('.agents/skills/figma-to-mobile/SKILL.md'),template==='frontend-mobile');assert.equal(exists('drizzle.config.ts'),template==='backend'||template==='fullstack-web');assert.equal(!!pkg.dependencies['better-auth'],template==='backend'||template==='fullstack-web');
 if(template==='frontend-mobile'){assert.equal(pkg.dependencies.nativewind,'5.0.0-rc.0');assert.ok(exists('src/styles/global.css'));}if(template==='fullstack-web')assert.ok(exists('src/app/api/hono/[[...route]]/route.ts'));
 assert.equal(run('doctor',root).status,0);
});
test('init preserves existing files and does not add app code',t=>{const root=sandbox(t);fs.writeFileSync(path.join(root,'AGENTS.md'),'team rules');fs.writeFileSync(path.join(root,'package.json'),'{}');const r=run('init',root,'--template','backend');assert.equal(r.status,2,r.stderr);assert.equal(fs.readFileSync(path.join(root,'AGENTS.md'),'utf8'),'team rules');assert.equal(fs.readFileSync(path.join(root,'package.json'),'utf8'),'{}');assert.ok(!fs.existsSync(path.join(root,'src')));});
test('update preserves edited managed file',t=>{const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','backend').status,0);const f=path.join(root,'AGENTS.md');fs.appendFileSync(f,'\nmy team edits\n');const result=run('update',root);assert.equal(result.status,2);assert.match(fs.readFileSync(f,'utf8'),/my team edits/);});
test('update restores missing AI file but not app file',t=>{const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','backend').status,0);fs.unlinkSync(path.join(root,'AGENTS.md'));fs.unlinkSync(path.join(root,'src/index.ts'));assert.equal(run('update',root).status,0);assert.ok(fs.existsSync(path.join(root,'AGENTS.md')));assert.ok(!fs.existsSync(path.join(root,'src/index.ts')));});
test('dry-run makes no directory',t=>{const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','frontend-web','--dry-run').status,0);assert.ok(!fs.existsSync(root));});
test('reject nonempty create and symlink destinations',t=>{const root=sandbox(t);fs.writeFileSync(path.join(root,'keep'),'ok');assert.equal(run(root,'--template','backend').status,1);const outside=path.join(root,'outside');fs.mkdirSync(outside);fs.symlinkSync(outside,path.join(root,'.agents'));assert.equal(run('init',root,'--template','backend').status,1);assert.deepEqual(fs.readdirSync(outside),[]);});
test('client filtering and opt-in Figma',t=>{const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','frontend-web','--clients','codex','--figma','--no-ci').status,0);assert.ok(fs.existsSync(path.join(root,'.codex/config.toml')));assert.ok(!fs.existsSync(path.join(root,'.claude')));assert.ok(!fs.existsSync(path.join(root,'.agents/agents')));assert.ok(!fs.existsSync(path.join(root,'.github')));});

test('Cursor-only configuration uses native rules, agents and shared skills',t=>{
 const root=path.join(sandbox(t),'demo'); const r=run(root,'--template','frontend-web','--clients','cursor','--figma');assert.equal(r.status,0,r.stderr);
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');const exists=f=>fs.existsSync(path.join(root,f));
 assert.match(read('.cursor/rules/engineering.mdc'),/alwaysApply: true/);assert.match(read('.cursor/rules/engineering.mdc'),/250/);
 assert.match(read('.cursor/agents/code-reviewer.md'),/readonly: true/);assert.match(read('.cursor/agents/qa-engineer.md'),/name: qa-engineer/);
 assert.ok(exists('.agents/skills/figma-to-web/SKILL.md'));assert.ok(!exists('.cursor/skills'));assert.ok(!exists('.agents/skills/hono-api/SKILL.md'));
 assert.ok(!exists('.claude'));assert.ok(!exists('.codex'));assert.ok(!exists('.agents/agents'));assert.ok(!exists('.agents/rules'));
 assert.deepEqual(JSON.parse(read('.cursor/mcp.json')),{mcpServers:{figma:{url:'https://mcp.figma.com/mcp'}}});
});
test('Cursor is default for all presets and Figma is opt-in for UI only',t=>{
 for(const template of ['frontend-web','frontend-mobile','backend','fullstack-web']){
  const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template',template,...(template==='backend'?['--figma']:[])).status,0);
  assert.ok(fs.existsSync(path.join(root,'.cursor/rules/engineering.mdc')));assert.ok(fs.existsSync(path.join(root,'.cursor/agents/qa-engineer.md')));assert.ok(!fs.existsSync(path.join(root,'.cursor/mcp.json')));
  assert.ok(JSON.parse(fs.readFileSync(path.join(root,'.agentic/manifest.json'))).options.clients.includes('cursor'));
 }
});
test('add Cursor to managed projects without changing existing source or clients',t=>{
 const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','frontend-web','--clients','antigravity,claude,codex','--figma').status,0);
 const manifest=path.join(root,'.agentic/manifest.json');const original=fs.readFileSync(manifest,'utf8');const source=path.join(root,'src/app/page.tsx');const sourceBefore=fs.readFileSync(source,'utf8');
 assert.equal(run('update',root,'--add-client','cursor','--dry-run').status,0);assert.equal(fs.readFileSync(manifest,'utf8'),original);assert.ok(!fs.existsSync(path.join(root,'.cursor')));
 assert.equal(run('update',root,'--add-client','cursor').status,0);assert.deepEqual(JSON.parse(fs.readFileSync(manifest)).options.clients,['antigravity','claude','codex','cursor']);assert.equal(fs.readFileSync(source,'utf8'),sourceBefore);assert.ok(fs.existsSync(path.join(root,'.cursor/mcp.json')));assert.ok(fs.existsSync(path.join(root,'.claude/agents/qa-engineer.md')));
 assert.equal(run('update',root,'--add-client','cursor').status,0);assert.equal(run('doctor',root).status,0);
});
test('adding Cursor preserves custom Cursor settings and rules',t=>{
 const root=path.join(sandbox(t),'demo');assert.equal(run(root,'--template','frontend-web','--clients','codex','--figma').status,0);
 fs.mkdirSync(path.join(root,'.cursor/rules'),{recursive:true});const f=path.join(root,'.cursor/mcp.json');const rule=path.join(root,'.cursor/rules/engineering.mdc');fs.writeFileSync(f,'{"mcpServers":{"custom":{"url":"https://example.com/mcp"}}}');fs.writeFileSync(rule,'team rule');
 assert.equal(run('update',root,'--add-client','cursor').status,2);assert.match(fs.readFileSync(f,'utf8'),/custom/);assert.equal(fs.readFileSync(rule,'utf8'),'team rule');assert.ok(fs.existsSync(path.join(root,'.cursor/agents/qa-engineer.md')));
 assert.equal(run('update',root,'--add-client','unknown').status,1);
});
