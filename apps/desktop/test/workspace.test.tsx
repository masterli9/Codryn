// @vitest-environment jsdom
import { act,cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { afterEach,beforeAll,expect,it,vi } from 'vitest';
import type { R3IpcRequest } from '@codryn/shared';
import { Workspace } from '../src/renderer/workspace.js';
import { R3Client } from '../src/renderer/r3-client.js';
import { id,provider,snapshot,time,run } from './ui-fixtures.js';
beforeAll(()=>{HTMLDialogElement.prototype.showModal=function(){this.open=true;};HTMLDialogElement.prototype.close=function(){this.open=false;};Object.defineProperty(window,'matchMedia',{value:()=>({matches:false,addEventListener:()=>undefined,removeEventListener:()=>undefined})});});afterEach(cleanup);
it('keeps script, image handlers and javascript links inert in an assistant message',async()=>{const html='<script>globalThis.codrynInjected=1</script><img src=x onerror="globalThis.codrynInjected=2"><a href="javascript:alert(1)">odkaz</a>';await setup('interrupted',html);expect(screen.getByText(html)).toBeTruthy();expect(document.querySelectorAll('script,img,a,iframe')).toHaveLength(0);expect(Reflect.get(globalThis,'codrynInjected')).toBeUndefined();});
async function setup(outcome:'failed'|'cancelled'|'interrupted'='failed',messageText?:string){
  const a=snapshot(),b=snapshot(2);if(messageText){const original=a.messages[0];if(!original)throw new Error('Missing message fixture');a.messages.push({...original,id:id(5000),role:'assistant',text:messageText});}a.run={...run(),state:outcome==='cancelled'?'finished':'interrupted',phase:outcome==='interrupted'?null:outcome};b.run={...run(),state:'running',phase:'waiting_for_model',endedAt:null};let settings=provider;const values=[a,b],submit=vi.fn(async(input:unknown)=>{void input;return {requestId:id(70),messageId:id(71),jobId:id(72),duplicate:false};});
  const client=new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});const call=vi.spyOn(client,'call').mockImplementation((async(operation:string,input:Record<string,unknown>)=>{switch(operation){case 'chat.draft.get':return {revision:0,draft:null};case 'chat.draft.save':return {revision:Number(input.expectedRevision)+1,draft:input.draft};case 'project.list':return [a.project];case 'chat.list':return values.map(value=>({...value.chat,agent:value.run?{state:value.run.state,phase:value.run.phase}:null}));case 'settings.get':return settings;case 'settings.select':settings={...settings,maxSteps:input.maxSteps as number};return settings;case 'stream.attach':return {subscriptionId:id(80),snapshot:values.find(value=>value.chat.id===input.chatId)};case 'chat.snapshot':return values.find(value=>value.chat.id===input.chatId);case 'stream.detach':return {detached:true};case 'run.active':return {projectId:b.project.id,chatId:b.chat.id,jobId:b.run?.jobId};case 'settings.removeKey':throw new Error('R3_PROJECT_BUSY: Probíhá běh.');case 'run.stop':b.run={...run(),state:'interrupted',phase:'cancelled'};return {status:'requested'};case 'run.submit':return submit(input);default:throw new Error(`Unexpected ${operation}`);}}) as typeof client.call);
  const diagnostics=vi.fn(async()=>({schemaVersion:1,requestId:id(90),sessionId:id(91),overallStatus:'failed',startedAt:time,finishedAt:time,durationMs:2,checks:[{checkId:'sqlite',status:'pass',code:'R0_OK',message:'Databáze je dostupná.',startedAt:time,finishedAt:time,durationMs:1,evidence:{}},{checkId:'git',status:'skipped',code:'R0_GIT_NOT_AVAILABLE',message:'Git není dostupný.',startedAt:time,finishedAt:time,durationMs:1,evidence:{}}]}));Object.assign(client,{runDiagnostics:diagnostics});
  render(<Workspace client={client}/>);await screen.findByRole('option',{name:a.project.displayName});fireEvent.change(screen.getByRole('combobox',{name:'Vybraný projekt'}),{target:{value:a.project.id}});await screen.findByRole('heading',{name:'Chat 1'});return {call,submit,diagnostics,client,values};
}
it('opens R0 diagnostics from the workspace and renders pass and skipped truthfully',async()=>{const {diagnostics}=await setup();fireEvent.click(screen.getByRole('button',{name:'Diagnostika'}));expect(diagnostics).not.toHaveBeenCalled();fireEvent.click(await screen.findByRole('button',{name:'Spustit diagnostiku'}));await screen.findByText('Databáze je dostupná.');expect(screen.getByText('Přeskočeno')).toBeTruthy();expect(screen.getByText('Diagnostika neprošla')).toBeTruthy();});
for(const outcome of ['failed','cancelled','interrupted'] as const)it(`prepares an editable ${outcome} retry, keeps it over a chat switch and submits only on explicit send`,async()=>{const {submit}=await setup(outcome);fireEvent.click(screen.getByRole('button',{name:'Nový pokus'}));expect(submit).not.toHaveBeenCalled();const text=screen.getByRole('textbox',{name:'Zadání úkolu'}) as HTMLTextAreaElement;expect(text.value).toBe('Oprav součet');fireEvent.change(text,{target:{value:'Oprav součet a doplň kontrolu'}});
  fireEvent.click(screen.getByRole('button',{name:'Chat 2'}));await screen.findByRole('heading',{name:'Chat 2'});expect((screen.getByRole('textbox',{name:'Zadání úkolu'}) as HTMLTextAreaElement).value).toBe('');fireEvent.click(screen.getByRole('button',{name:'Chat 1'}));await screen.findByRole('heading',{name:'Chat 1'});expect((screen.getByRole('textbox',{name:'Zadání úkolu'}) as HTMLTextAreaElement).value).toBe('Oprav součet a doplň kontrolu');fireEvent.click(screen.getByRole('button',{name:'Odeslat úkol'}));await waitFor(()=>expect(submit).toHaveBeenCalledTimes(1));const input=submit.mock.calls[0]?.[0] as unknown as Extract<R3IpcRequest,{operation:'run.submit'}>;expect(input).toMatchObject({chatId:id(1),task:'Oprav součet a doplň kontrolu',retryOfRequestId:id(10)});expect(input.requestId).not.toBe(id(10));});
it('returns from busy settings to a different active chat after renderer reload and allows stopping',async()=>{const {call}=await setup();fireEvent.click(screen.getByRole('button',{name:'Nastavení'}));fireEvent.click(await screen.findByRole('button',{name:'Odstranit klíč'}));fireEvent.click(await screen.findByRole('button',{name:'Přejít k aktivnímu běhu'}));await screen.findByRole('heading',{name:'Chat 2'});expect(screen.queryByRole('dialog')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Zastavit'}));await waitFor(()=>expect(call).toHaveBeenCalledWith('run.stop',expect.objectContaining({chatId:id(2)})));expect(call.mock.calls.filter(([op])=>op==='chat.snapshot').length).toBeLessThanOrEqual(1);});
it('keeps settings usable when the active run has already ended',async()=>{const {call}=await setup();fireEvent.click(screen.getByRole('button',{name:'Nastavení'}));fireEvent.click(await screen.findByRole('button',{name:'Odstranit klíč'}));await screen.findByRole('button',{name:'Přejít k aktivnímu běhu'});call.mockResolvedValueOnce(null);fireEvent.click(screen.getByRole('button',{name:'Přejít k aktivnímu běhu'}));await screen.findByText('Aktivní běh už skončil. Zavřete nastavení a pokračujte v chatu.');expect(screen.getByRole('button',{name:'Zavřít dialog'})).toBeTruthy();expect(screen.queryByRole('button',{name:'Zastavit'})).toBeNull();});
it('does not expose stop when the target finishes between lookup and attach',async()=>{const {values}=await setup();fireEvent.click(screen.getByRole('button',{name:'Nastavení'}));fireEvent.click(await screen.findByRole('button',{name:'Odstranit klíč'}));const button=await screen.findByRole('button',{name:'Přejít k aktivnímu běhu'});const target=values[1];if(!target)throw new Error('Missing fixture');target.run={...run(),state:'finished',phase:'completed'};fireEvent.click(button);await screen.findByRole('heading',{name:'Chat 2'});expect(screen.queryByRole('button',{name:'Zastavit'})).toBeNull();});
it('shows a diagnostics error, prevents duplicate runs and permits an explicit retry',async()=>{const {diagnostics}=await setup();let reject:(error:Error)=>void=()=>undefined;diagnostics.mockImplementationOnce(()=>new Promise((_resolve,fail)=>{reject=fail;}));fireEvent.click(screen.getByRole('button',{name:'Diagnostika'}));const button=await screen.findByRole('button',{name:'Spustit diagnostiku'});fireEvent.click(button);fireEvent.click(button);expect(diagnostics).toHaveBeenCalledTimes(1);reject(new Error('Diagnostika není dostupná během jiného běhu.'));await screen.findByRole('alert');fireEvent.click(screen.getByRole('button',{name:'Spustit diagnostiku'}));await screen.findByText('Databáze je dostupná.');expect(diagnostics).toHaveBeenCalledTimes(2);});
it('reuses the whole submit payload after a lost answer even if provider settings changed',async()=>{
  const {call,submit}=await setup();
  submit.mockRejectedValueOnce(new Error('Ztracená odpověď'));
  fireEvent.click(screen.getByRole('button',{name:'Nový pokus'}));
  fireEvent.click(screen.getByRole('button',{name:'Odeslat úkol'}));
  await screen.findByRole('alert');
  expect(submit.mock.calls[0]?.[0]).toMatchObject({maxSteps:16});

  fireEvent.click(screen.getByRole('button',{name:'Nastavení'}));
  const limit=await screen.findByRole<HTMLInputElement>('spinbutton',{name:'Limit kroků'});
  await waitFor(()=>expect(limit.value).toBe('16'));
  const save=screen.getByRole<HTMLButtonElement>('button',{name:'Uložit limit'});
  fireEvent.change(limit,{target:{value:'8'}});
  fireEvent.click(save);
  await waitFor(()=>{
    expect(call).toHaveBeenCalledWith('settings.select',{mode:provider.mode,maxSteps:8});
    expect(limit.value).toBe('8');
    expect(limit.disabled).toBe(false);
    expect(save.disabled).toBe(true);
  });

  fireEvent.click(screen.getByRole('button',{name:'Zavřít dialog'}));
  fireEvent.click(screen.getByRole('button',{name:'Odeslat úkol'}));
  await waitFor(()=>expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1]?.[0]).toMatchObject({maxSteps:16});
  expect(submit.mock.calls[1]?.[0]).toEqual(submit.mock.calls[0]?.[0]);
});

it('does not reserve a detail column before a chat is selected', async () => {
  const client = new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});
  vi.spyOn(client,'call').mockImplementation((async (operation:string) => operation === 'project.list' ? [] : provider) as typeof client.call);
  const view = render(<Workspace client={client}/>);
  await screen.findByRole('heading',{name:'Začněte projektem'});
  expect(view.container.querySelector('.shell')?.classList.contains('detail-open')).toBe(false);
});

it('replaces loading with an error when the chat cannot be attached', async () => {
  const value = snapshot();
  const client = new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});
  vi.spyOn(client,'call').mockImplementation((async (operation:string) => {
    if (operation === 'project.list') return [value.project];
    if (operation === 'settings.get') return provider;
    if (operation === 'chat.list') return [value.chat];
    throw new Error('unavailable');
  }) as typeof client.call);
  render(<Workspace client={client}/>);
  await screen.findByRole('option',{name:value.project.displayName});
  fireEvent.change(screen.getByRole('combobox',{name:'Vybraný projekt'}),{target:{value:value.project.id}});
  await screen.findByRole('heading',{name:'Chat se nepodařilo načíst'});
  expect(screen.queryByRole('heading',{name:'Načítání chatu…'})).toBeNull();
  expect(screen.getByRole('button',{name:'Obnovit chat'})).toBeTruthy();
});

it('ignores a delayed history page after switching chats',async()=>{
  const {call,values}=await setup();const first=values[0];if(!first)throw new Error('fixture');
  first.beforeMessageSequence=2;
  fireEvent.click(screen.getByRole('button',{name:'Chat 1'}));
  await screen.findByRole('button',{name:'Starší zprávy'});
  let finish:(value:unknown)=>void=()=>undefined;
  call.mockImplementationOnce((()=>new Promise<unknown>(resolve=>{finish=resolve;})) as typeof R3Client.prototype.call);
  fireEvent.click(screen.getByRole('button',{name:'Starší zprávy'}));
  fireEvent.click(screen.getByRole('button',{name:'Chat 2'}));
  await screen.findByRole('heading',{name:'Chat 2'});
  await act(async()=>finish({messages:[{...first.messages[0],id:id(9000),text:'Stará zpráva jiného chatu'}],beforeMessageSequence:null}));
  await waitFor(()=>expect(screen.queryByText('Stará zpráva jiného chatu')).toBeNull());
});
it('invalidates an in-flight historical detail when reloading project chats',async()=>{
  const {call,values}=await setup();let finish:(value:unknown)=>void=()=>undefined;
  call.mockImplementationOnce((()=>new Promise<unknown>(resolve=>{finish=resolve;})) as typeof R3Client.prototype.call);
  fireEvent.click(screen.getByRole('button',{name:'Detail běhu'}));
  const first=values[0];if(!first)throw new Error('fixture');
  fireEvent.change(screen.getByRole('combobox',{name:'Vybraný projekt'}),{target:{value:first.project.id}});
  await screen.findByRole('heading',{name:'Chat 1'});
  await act(async()=>finish({...first,run:first.run}));
  await waitFor(()=>expect(screen.queryByText(/Historický běh/)).toBeNull());
});

it('ignores a delayed historical-detail error after switching chats',async()=>{
  const {call}=await setup();let reject:(error:Error)=>void=()=>undefined;
  call.mockImplementationOnce((()=>new Promise<unknown>((_resolve,fail)=>{reject=fail;})) as typeof R3Client.prototype.call);
  fireEvent.click(screen.getByRole('button',{name:'Detail běhu'}));
  fireEvent.click(screen.getByRole('button',{name:'Chat 2'}));
  await screen.findByRole('heading',{name:'Chat 2'});
  await act(async()=>reject(new Error('Chyba detailu předchozího chatu')));
  expect(screen.queryByText('Chyba detailu předchozího chatu')).toBeNull();
});
it('focuses the task field by physical shortcut even when AltGr changes the letter',async()=>{
 await setup();const input=screen.getByRole('textbox',{name:'Zadání úkolu'});
 fireEvent.keyDown(window,{key:'ł',code:'KeyL',ctrlKey:true,altKey:true});expect(document.activeElement).toBe(input);
 fireEvent.keyDown(window,{key:'ń',code:'KeyN',ctrlKey:true,altKey:true});expect(await screen.findByRole('dialog',{name:'Nový chat'})).toBeTruthy();
});

it('shows backend agent summaries in unselected chats and updates them without switching away',async()=>{
 const {values}=await setup();
 expect(screen.getByRole('button',{name:'Chat 1',description:/Chyba/})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Chat 2',description:/Čeká.*Na odpověď modelu/})).toBeTruthy();
 const other=values[1];if(!other)throw new Error('fixture');
 other.run={...run(),state:'finished',phase:'completed'};
 await waitFor(()=>expect(screen.getByRole('button',{name:'Chat 2',description:/Skončil/})).toBeTruthy(),{timeout:5000});
 expect(screen.getByRole('heading',{name:'Chat 1'})).toBeTruthy();
});
