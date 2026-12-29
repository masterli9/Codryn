import { expect,it } from 'vitest';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createR2Project } from '@codryn/test-support';
import { createR3Profile,launchR3Desktop } from '../support/src/r3-desktop.js';
import { scanForMarker } from '../support/src/r3-adverse.js';
const executable=process.env.CODRYN_PACKAGED_EXE??'apps/desktop/out/Codryn-win32-x64/Codryn.exe',marker=['codryn','synthetic','desktop','secret','2026'].join('-');
const scan=(directory:string)=>scanForMarker(directory,marker);
async function scanLiveDatabase(profile:string){
  for(const name of ['codryn.sqlite','codryn.sqlite-wal']){
    const bytes=await readFile(join(profile,name));
    expect(bytes.includes(Buffer.from(marker,'utf8'))).toBe(false);
    expect(bytes.includes(Buffer.from(marker,'utf16le'))).toBe(false);
  }
}
it('protects a saved/replaced key through restart and removes it; the UI only receives metadata',async()=>{
  const fixture=await createR2Project('non-git'),profile=await createR3Profile('secrets');let desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root});
  try{await desktop.window.getByRole('button',{name:'Nastavení',exact:true}).click();await desktop.window.getByLabel('Nový API klíč',{exact:true}).fill(marker);await desktop.window.getByRole('button',{name:'Uložit klíč',exact:true}).click();await desktop.window.getByText('Klíč je uložen chráněně',{exact:false}).waitFor();expect(await desktop.window.getByLabel('Nový API klíč',{exact:true}).inputValue()).toBe('');await desktop.close();await scan(profile);
    desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root});await desktop.window.getByRole('button',{name:'Nastavení',exact:true}).click();await desktop.window.getByText('Klíč je uložen chráněně',{exact:false}).waitFor();expect(await desktop.window.getByLabel('Nový API klíč',{exact:true}).inputValue()).toBe('');await desktop.window.getByLabel('Nový API klíč',{exact:true}).fill(marker+'-replacement');await desktop.window.getByRole('button',{name:'Uložit klíč',exact:true}).click();await desktop.window.getByText('verze 2',{exact:false}).waitFor();await desktop.close();
    desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root});await desktop.window.getByRole('button',{name:'Nastavení',exact:true}).click();await desktop.window.getByText('Klíč je uložen chráněně',{exact:false}).waitFor();await desktop.window.getByRole('button',{name:'Odstranit klíč',exact:true}).click();await desktop.window.getByText('Klíč není uložen',{exact:false}).waitFor();await desktop.close();desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root});await desktop.window.getByRole('button',{name:'Nastavení',exact:true}).click();await desktop.window.getByText('Klíč není uložen',{exact:false}).waitFor();await scanLiveDatabase(profile);
  }finally{try{await desktop.close();await scan(profile);}finally{await fixture.close();}}
},60000);
it('shows stdout and stderr before command completion and redacts secrets in model, output and legacy result',async()=>{
  const fixture=await createR2Project('non-git'),profile=await createR3Profile('stream');await writeFile(join(fixture.root,'secret-fixture.txt'),marker);await writeFile(join(fixture.root,'stream-child.mjs'),"import {readFileSync,existsSync} from 'node:fs';const value=readFileSync('secret-fixture.txt','utf8');process.stdout.write('stdout '+value+' '+'.'.repeat(256)+'\\n');process.stderr.write('stderr '+value+' '+'.'.repeat(256)+'\\n');const timer=setInterval(()=>{if(existsSync('latch')){clearInterval(timer);process.exit(0);}},50);\n");
  let desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root,scenario:'stream'});
  try{const page=desktop.window;await page.getByRole('button',{name:'Nastavení',exact:true}).click();await page.getByLabel('Nový API klíč',{exact:true}).fill(marker);await page.getByRole('button',{name:'Uložit klíč',exact:true}).click();await page.getByText('Klíč je uložen chráněně',{exact:false}).waitFor();await page.getByRole('button',{name:'Zavřít dialog',exact:true}).click();await page.getByRole('button',{name:'Otevřít projekt',exact:true}).click();await page.getByRole('button',{name:'Uložit chat',exact:true}).click();await page.getByRole('textbox',{name:'Zadání úkolu'}).fill('Zobraz průběh fixture.');await page.getByRole('button',{name:'Odeslat úkol'}).click();await page.getByRole('tab',{name:'Aktivita',exact:true}).click();await page.getByRole('button',{name:'Povolit jednou',exact:true}).waitFor({timeout:20000});await page.getByRole('button',{name:'Povolit jednou',exact:true}).click();await page.getByText('stdout [redacted]',{exact:false}).waitFor();await page.getByText('stderr [redacted]',{exact:false}).waitFor();expect(await page.getByRole('button',{name:'Zastavit',exact:true}).count()).toBe(1);expect(await page.locator('body').innerText()).not.toContain(marker);await writeFile(join(fixture.root,'latch'),'release');await page.getByRole('button',{name:'Zastavit',exact:true}).waitFor({state:'hidden',timeout:20000});await desktop.close();await scan(profile);
    const db=new DatabaseSync(join(profile,'codryn.sqlite'),{readOnly:true});expect(JSON.stringify(db.prepare('SELECT result_json FROM agent_run_details').all())).not.toContain(marker);expect(JSON.stringify(db.prepare('SELECT text FROM chat_messages').all())).not.toContain(marker);expect(JSON.stringify(db.prepare('SELECT text FROM command_outputs').all())).not.toContain(marker);db.close();
    desktop=await launchR3Desktop({executable,profileRoot:profile,projectRoot:fixture.root});await desktop.window.getByRole('combobox',{name:'Vybraný projekt'}).selectOption({index:1});expect(await desktop.window.locator('body').innerText()).not.toContain(marker);
  }finally{try{await desktop.close();await scan(profile);}finally{await fixture.close();}}
},60000);
