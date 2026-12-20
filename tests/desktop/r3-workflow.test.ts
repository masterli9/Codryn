import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { readFile,writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { createR2Project } from '@codryn/test-support';
import { createR3Profile,launchR3Desktop } from '../support/src/r3-desktop.js';
const workflowTimeoutMs=60000;
for(const mode of ['git','non-git'] as const)describe(mode,()=>{
  let fixture:Awaited<ReturnType<typeof createR2Project>>,desktop:Awaited<ReturnType<typeof launchR3Desktop>>,before:Buffer;
  let index:Buffer|undefined,status:string|undefined,head:string|undefined;
  let earlierAttemptFailed = false;
  const git=async(args:string[])=> (await promisify(execFile)('git',args,{cwd:fixture.root,timeout:5000,windowsHide:true,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}})).stdout;
  beforeAll(async()=>{fixture=await createR2Project(mode);before=await readFile(join(fixture.root,'sum.mjs'));await writeFile(join(fixture.root,'user-note.txt'),'Untracked user work\n');if(mode==='git'){await writeFile(join(fixture.root,'README.md'),'Staged user work\n');await git(['add','README.md']);await writeFile(join(fixture.root,'README.md'),'Staged user work\nUnstaged user work\n');index=await readFile(join(fixture.root,'.git','index'));status=await git(['status','--porcelain=v1','-z']);head=await git(['rev-parse','HEAD']);}desktop=await launchR3Desktop({executable:process.env.CODRYN_PACKAGED_EXE??'apps/desktop/out/Codryn-win32-x64/Codryn.exe',profileRoot:await createR3Profile(mode),projectRoot:fixture.root});await desktop.window.getByRole('button',{name:'Otevřít projekt',exact:true}).click();await desktop.window.getByRole('textbox',{name:'Název chatu'}).fill(`Reference ${mode}`);await desktop.window.getByRole('button',{name:'Uložit chat',exact:true}).click();await desktop.window.getByRole('textbox',{name:'Zadání úkolu'}).waitFor();},60000);
  afterAll(async()=>{await desktop?.close();await fixture?.close();},60000);
  for(let attempt=1;attempt<=10;attempt++)it(`${mode} ${attempt}/10: real permission, test, diff and UI return`,async(context)=>{
    if (earlierAttemptFailed) { context.skip(); return; }
    const page=desktop.window, startedAt=Date.now(), caseDeadline=startedAt+workflowTimeoutMs;
    const timings: Record<string,number> = {};
    let phase='submit', outcome='failed';
    const remaining=()=>{
      const time=caseDeadline-Date.now();
      if(time<=0)throw new Error('R3_DESKTOP_WORKFLOW_DEADLINE');
      return time;
    };
    try {
      await page.getByRole('textbox',{name:'Zadání úkolu'}).fill(`Pokus ${attempt}: oprav součet a ověř výsledek.`,{timeout:remaining()});
      await page.getByRole('button',{name:'Odeslat úkol'}).click({timeout:remaining()});
      phase='permission';
      await page.getByRole('button',{name:'Povolit jednou',exact:true}).waitFor({timeout:remaining()});
      timings.permissionVisibleMs=Date.now()-startedAt;
      expect(await readFile(join(fixture.root,'sum.mjs'),'utf8')).toContain('a + b');
      await page.getByRole('button',{name:'Povolit jednou',exact:true}).click({timeout:remaining()});
      phase='verification';
      await page.locator('[data-verification="verified"]').waitFor({timeout:remaining()});
      timings.verifiedMs=Date.now()-startedAt;
      phase='return';
      await page.getByRole('button',{name:'Vrátit celou sadu',exact:true}).click({timeout:remaining()});
      await page.getByRole('button',{name:'Potvrdit návrat',exact:true}).click({timeout:remaining()});
      await page.getByRole('dialog').waitFor({state:'hidden',timeout:remaining()});
      timings.returnedMs=Date.now()-startedAt;
      phase='baseline';
      expect(await readFile(join(fixture.root,'sum.mjs'))).toEqual(before);
      expect(await page.getByRole('textbox',{name:'Zadání úkolu'}).inputValue()).toBe('');
    if(mode==='git'){expect(await readFile(join(fixture.root,'.git','index'))).toEqual(index);expect(await git(['status','--porcelain=v1','-z'])).toBe(status);expect(await git(['rev-parse','HEAD'])).toBe(head);}expect(await readFile(join(fixture.root,'user-note.txt'),'utf8')).toBe('Untracked user work\n');
    phase='audit';
    const db=new DatabaseSync(join(desktop.artifacts,'codryn.sqlite'),{readOnly:true}),job=db.prepare('SELECT * FROM desktop_jobs ORDER BY created_at DESC LIMIT 1').get();const tools=db.prepare("SELECT tool_id,state,safe_result_json FROM tool_calls WHERE run_id=? AND tool_id<>'change.revert' ORDER BY created_at").all(String(job?.run_id));expect(tools.map(tool=>({id:tool.tool_id,state:tool.state}))).toEqual(['text.search','file.read','file.patch','command.run'].map(id=>({id,state:'succeeded'})));expect(db.prepare('SELECT state,claimed FROM permission_requests WHERE call_id=(SELECT call_id FROM tool_calls WHERE run_id=? AND tool_id=?)').get(String(job?.run_id),'command.run')).toMatchObject({state:'allowed_once',claimed:1});const events=db.prepare('SELECT event_type,payload_json FROM events WHERE session_id=? ORDER BY rowid').all(String(job?.run_id));db.close();await writeFile(join(desktop.artifacts,`attempt-${attempt}.json`),JSON.stringify({mode,attempt,tools,events,returnedToBaseline:true},null,2));
    outcome='passed';
    } catch(error) {
      earlierAttemptFailed=true;
      await page.screenshot({path:join(desktop.artifacts,`failed-${attempt}.png`),timeout:5000}).catch(()=>undefined);
      throw error;
    } finally {
      console.info(JSON.stringify({profile:'R3 desktop workflow',mode,attempt,outcome,phase,caseBudgetMs:workflowTimeoutMs,totalMs:Date.now()-startedAt,timings}));
    }
  },workflowTimeoutMs);
});
