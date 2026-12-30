// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen,act,within } from '@testing-library/react';
import { afterEach,beforeAll,expect,it,vi } from 'vitest';
import type { R3ChangeView,R3Snapshot } from '@codryn/shared';
import { R3Client } from '../src/renderer/r3-client.js';
import { RunDetail } from '../src/renderer/components/run-detail.js';
import { activity,id,snapshot } from './ui-fixtures.js';
afterEach(cleanup);
beforeAll(()=>{HTMLDialogElement.prototype.showModal=function(){this.open=true;};HTMLDialogElement.prototype.close=function(){this.open=false;};});
function openActivity(){fireEvent.click(screen.getByRole('tab',{name:'Aktivita'}));}
function setup(read:()=>Promise<unknown>){const client=new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});vi.spyOn(client,'call').mockImplementation(read as typeof client.call);const show=(value:R3Snapshot)=> <RunDetail client={client} snapshot={value} detail={null} busy={false} refresh={async()=>undefined} close={()=>undefined}/>;return {show,client};}
const changes = { setId: id(42), entryCount: 1, recoveryRequired: false };
function changeView(workspaceRevision: number): R3ChangeView {
  return {
    summary: changes, observedSetSequence: 1, workspaceRevision,
    entries: [{ id: id(43), path: 'example.ts', sequence: 1, kind: 'patch', reversesId: null }],
    diffs: [], baseline: { mode: 'non-git', reason: 'not_repository' }
  };
}

it.each(['conflicted', 'recovery_required'] as const)('reports a partial return without inventing a foreign edit (%s)', async status => {
  const read = vi.fn<() => Promise<unknown>>().mockResolvedValueOnce(changeView(1))
    .mockResolvedValueOnce({ status, revertedIds: [id(44)], blockedIds: [id(43)] })
    .mockResolvedValue(changeView(2));
  const { show } = setup(read);
  render(show({ ...snapshot(), changes }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vrátit změnu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Potvrdit návrat' }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe(status === 'conflicted'
    ? 'Návrat se nepodařilo dokončit. Některé změny mohou být vrácené; načtěte aktuální detail.'
    : 'Návrat vyžaduje bezpečnou obnovu.');
  expect(alert.textContent).not.toContain('Novější obsah');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(read).toHaveBeenCalledTimes(3);
});

it('coalesces a burst of cursors and only enables actions for the latest diff', async () => {
  const first = Promise.withResolvers<R3ChangeView>(), latest = Promise.withResolvers<R3ChangeView>();
  const read = vi.fn<() => Promise<unknown>>().mockReturnValueOnce(first.promise).mockReturnValue(latest.promise);
  const { show } = setup(read), value = { ...snapshot(), changes };
  const rendered = render(show(value));
  for (let cursor = 3; cursor <= 12; cursor++) rendered.rerender(show({ ...value, cursor }));
  expect(read).toHaveBeenCalledTimes(1);
  await act(async () => first.resolve(changeView(1)));
  expect(read).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Načítání změn…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Vrátit změnu' })).toBeNull();
  await act(async () => latest.resolve(changeView(12)));
  expect(screen.getByText(/revize 12/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Vrátit změnu' })).toHaveProperty('disabled', false);
  expect(read).toHaveBeenCalledTimes(2);
});

it('drops queued reads on unmount', async () => {
  const first = Promise.withResolvers<R3ChangeView>();
  const read = vi.fn(() => first.promise);
  const { show } = setup(read), value = { ...snapshot(), changes };
  const rendered = render(show(value));
  rendered.rerender(show({ ...value, cursor: 3 }));
  rendered.unmount();
  await act(async () => first.resolve(changeView(1)));
  expect(read).toHaveBeenCalledTimes(1);
});

it('ignores a superseded error and reports the latest error', async () => {
  const first = Promise.withResolvers<R3ChangeView>(), latest = Promise.withResolvers<R3ChangeView>();
  const read = vi.fn<() => Promise<unknown>>().mockReturnValueOnce(first.promise).mockReturnValue(latest.promise);
  const { show } = setup(read), value = { ...snapshot(), changes };
  const rendered = render(show(value));
  rendered.rerender(show({ ...value, cursor: 3 }));
  await act(async () => first.reject(new Error('Old read failed')));
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => latest.reject(new Error('Latest read failed')));
  expect(screen.getByRole('alert').textContent).toBe('Latest read failed');
});

it('discards an old manual reload error and queued reads after switching chats', async () => {
  const old = Promise.withResolvers<R3ChangeView>();
  const read = vi.fn<() => Promise<unknown>>().mockResolvedValueOnce(changeView(1))
    .mockReturnValueOnce(old.promise).mockResolvedValue(changeView(3));
  const { show } = setup(read), value = { ...snapshot(), changes };
  const rendered = render(show(value));
  fireEvent.click(await screen.findByRole('button', { name: 'Načíst aktuální detail' }));
  rendered.rerender(show({ ...value, cursor: 3 }));
  rendered.rerender(show({ ...snapshot(2), changes }));
  await screen.findByText(/revize 3/);
  await act(async () => old.reject(new Error('Old reload failed')));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(/revize 3/)).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(3);
});

it('reads a new diff after revert even if a cursor refresh is already pending', async () => {
  const revert = Promise.withResolvers<{ status: string }>(), before = Promise.withResolvers<R3ChangeView>();
  const read = vi.fn<() => Promise<unknown>>().mockResolvedValueOnce(changeView(1))
    .mockReturnValueOnce(revert.promise).mockReturnValueOnce(before.promise).mockResolvedValue(changeView(3));
  const { show } = setup(read), value = { ...snapshot(), changes };
  const rendered = render(show(value));
  fireEvent.click(await screen.findByRole('button', { name: 'Vrátit změnu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Potvrdit návrat' }));
  rendered.rerender(show({ ...value, cursor: 3 }));
  await act(async () => revert.resolve({ status: 'reverted' }));
  expect(read).toHaveBeenCalledTimes(3);
  await act(async () => before.resolve(changeView(2)));
  await screen.findByText(/revize 3/);
  expect(read).toHaveBeenCalledTimes(4);
});

it('distinguishes a rejected diff from loading and reports a recovered empty diff',async()=>{
  const changes={setId:id(42),entryCount:0,recoveryRequired:false};
  const empty:R3ChangeView={summary:changes,observedSetSequence:0,workspaceRevision:1,entries:[],diffs:[],baseline:{mode:'non-git',reason:'not_repository'}};
  const failure='R3_PROJECT_UNAVAILABLE: Složka projektu není dostupná.';
  const read=vi.fn<()=>Promise<unknown>>()
    .mockRejectedValueOnce(new Error(failure))
    .mockRejectedValueOnce(new Error('activity unavailable'))
    .mockResolvedValueOnce(empty);
  const {show}=setup(read),value={...snapshot(),changes};
  const rendered=render(show(value));
  expect(screen.getByText('Načítání změn…')).toBeTruthy();
  await screen.findByText(failure);
  expect(screen.queryByText('Načítání změn…')).toBeNull();
  openActivity();fireEvent.click(screen.getByRole('button',{name:'Starší aktivita'}));
  const activityError='Starší aktivitu nelze načíst. Zkuste to znovu.';
  await screen.findByText(activityError);
  expect(screen.getByText(failure)).toBeTruthy();
  rendered.rerender(show({...value,cursor:3}));
  await screen.findByText('Sada neobsahuje žádné změny k zobrazení.');
  expect(screen.queryByText(failure)).toBeNull();
  expect(screen.getByText(activityError)).toBeTruthy();
});
it('distinguishes existing user Git changes from agent changes in the run detail', async () => {
  const changes = { setId: id(42), entryCount: 1, recoveryRequired: false };
  const path = 'src/value.ts';
  const head = 'a'.repeat(40);
  const detail: R3ChangeView = {
    summary: changes, observedSetSequence: 1, workspaceRevision: 2,
    baseline: {
      mode: 'git', branch: 'main', head, conflicts: [],
      status: [{ path, xy: ' M' }, { path: 'notes.txt', xy: '??' }]
    },
    entries: [{ id: id(43), path, sequence: 1, kind: 'patch', reversesId: null }],
    diffs: [{
      path, beforeHash: 'b'.repeat(64), afterHash: 'c'.repeat(64), status: 'changed', truncated: false,
      lines: [
        { kind: 'context', text: '// Existing user edit' },
        { kind: 'removed', text: 'export const value = 1;' },
        { kind: 'added', text: 'export const value = 2;' }
      ]
    }]
  };
  const { show } = setup(async () => detail);
  render(show({ ...snapshot(), changes }));

  const disclosure = await screen.findByText('Výchozí Git stav');
  fireEvent.click(disclosure);
  const baseline = disclosure.closest('details');
  if (!baseline) throw new Error('Missing Git baseline disclosure.');
  expect(baseline.open).toBe(true);
  expect(within(baseline).getByText(`Větev main · ${head}`)).toBeTruthy();
  expect(within(baseline).getByText('M src/value.ts')).toBeTruthy();
  expect(within(baseline).getByText('?? notes.txt')).toBeTruthy();
  expect(within(baseline).queryByRole('button', { name: 'Vrátit změnu' })).toBeNull();

  const agentChange = screen.getByRole('article');
  expect(within(agentChange).getByRole('heading', { name: 'src/value.ts · změněno' })).toBeTruthy();
  expect(within(agentChange).getByText('// Existing user edit').className).toBe('context');
  expect(within(agentChange).getByText('+ export const value = 2;').className).toBe('added');
  expect(within(agentChange).queryByText(/notes\.txt/u)).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Vrátit změnu$/u })).toHaveLength(1);
});
it('retains older activity through refresh, deduplicates overlap and keeps the oldest cursor',async()=>{
  const read=vi.fn(async()=>({items:[activity(1),activity(2)],beforeSequence:null})),{show}=setup(read),value=snapshot();const view=render(show(value));
  openActivity();fireEvent.click(screen.getByRole('button',{name:'Starší aktivita'}));await screen.findByText('Aktivita 1',{selector:'.audit-event > summary'});
  view.rerender(show({...value,cursor:3,activity:[activity(2),activity(3)],beforeActivitySequence:2}));
  expect(screen.getByText('Aktivita 1',{selector:'.audit-event > summary'})).toBeTruthy();expect(screen.getAllByText('Aktivita 2',{selector:'.audit-event > summary'})).toHaveLength(1);expect(screen.getByText('Aktivita 3',{selector:'.audit-event > summary'})).toBeTruthy();expect(screen.queryByRole('button',{name:'Starší aktivita'})).toBeNull();
});
for(const change of ['run','chat'] as const)it(`ignores a delayed activity page after a ${change} switch`,async()=>{
  let resolve:(value:unknown)=>void=()=>undefined;const {show}=setup(()=>new Promise(done=>{resolve=done;}));const view=render(show(snapshot()));openActivity();fireEvent.click(screen.getByRole('button',{name:'Starší aktivita'}));
  view.rerender(show(change==='run'?snapshot(1,11):snapshot(2)));await act(async()=>resolve({items:[activity(1)],beforeSequence:null}));expect(screen.queryByText('Aktivita 1')).toBeNull();
});
it('coalesces double pagination clicks',async()=>{const read=vi.fn(()=>new Promise(()=>undefined)),{show}=setup(read);render(show(snapshot()));openActivity();const button=screen.getByRole('button',{name:'Starší aktivita'});fireEvent.click(button);fireEvent.click(button);expect(read).toHaveBeenCalledTimes(1);});
it('reaches all 101 activities by accessible controls and retains the oldest decision after refresh',async()=>{
  const oldest={...activity(1),summary:'Nejstarší rozhodnutí',details:[{label:'Důvod',value:'Výslovně zamítnuto uživatelem'}]},read=vi.fn(async()=>({items:[oldest,...Array.from({length:50},(_,n)=>activity(n+2))],beforeSequence:null})),{show}=setup(read),value={...snapshot(),activity:Array.from({length:50},(_,n)=>activity(n+52)),beforeActivitySequence:52};
  const view=render(show(value));openActivity();const next=screen.getByRole('button',{name:'Starší aktivita'});next.focus();expect(document.activeElement).toBe(next);fireEvent.click(next);await screen.findByText('Nejstarší rozhodnutí',{selector:'.audit-event > summary'});
  const decision=screen.getByText('Nejstarší rozhodnutí',{selector:'.audit-event > summary'});expect(decision.tagName).toBe('SUMMARY');(decision as HTMLElement).focus();expect(document.activeElement).toBe(decision);decision.closest('details')?.setAttribute('open','');expect(screen.getByText('Důvod: Výslovně zamítnuto uživatelem')).toBeTruthy();expect(view.container.querySelectorAll('.audit-event > summary')).toHaveLength(101);
  view.rerender(show({...value,cursor:1000,activity:Array.from({length:50},(_,n)=>activity(n+53)),beforeActivitySequence:53}));expect(screen.getByText('Nejstarší rozhodnutí',{selector:'.audit-event > summary'})).toBeTruthy();expect(view.container.querySelectorAll('.audit-event > summary')).toHaveLength(102);expect(screen.queryByRole('button',{name:'Starší aktivita'})).toBeNull();
  view.rerender(show(snapshot(2)));expect(screen.queryByText('Nejstarší rozhodnutí')).toBeNull();expect(screen.queryByText('Aktivita 102')).toBeNull();
});
it('renders model and command HTML as inert text and exposes both truncation notices',async()=>{
  const html='<script>globalThis.codrynInjected=1</script><img src=x onerror="globalThis.codrynInjected=2"><a href="javascript:alert(1)">odkaz</a>',{show}=setup(async()=>({callId:'call',chunks:[{sequence:1,stream:'stdout',text:html}],afterSequence:null,truncated:true})),value=snapshot();
  value.commands=[{callId:'call',executable:'node',args:['fixture'],cwd:'fixture',status:'succeeded',exitCode:0,durationMs:20,treeStopped:true,stdoutTail:html,stderrTail:html,truncated:true,outputAvailable:true}];value.activity=[{...activity(1),summary:html,details:[{label:'HTML',value:html}],detailsTruncated:true}];
  const view=render(show(value));expect(screen.getByText('Výstup je zkrácený.')).toBeTruthy();expect(screen.getByText('Podrobnosti byly zkráceny.')).toBeTruthy();openActivity();fireEvent.click(screen.getByRole('button',{name:'Zobrazit výstup'}));await screen.findByText('Výstup byl zkrácen na uložený limit.');expect(view.container.querySelectorAll('script,img,a,iframe')).toHaveLength(0);expect(view.container.textContent).toContain(html);expect(Reflect.get(globalThis,'codrynInjected')).toBeUndefined();
});

it('explains empty command and activity sections', () => {
  const {show}=setup(async()=>undefined);
  render(show({...snapshot(),commands:[],activity:[],beforeActivitySequence:null}));
  expect(screen.getByText('Žádné příkazy.')).toBeTruthy();
  expect(screen.getByText('Zatím žádná aktivita.')).toBeTruthy();
});

it('switches detail sections by keyboard without losing the visible error', async () => {
  const {show}=setup(async()=>{throw new Error('offline');});
  render(show(snapshot()));
  const changes=screen.getByRole('tab',{name:'Změny'});
  changes.focus();fireEvent.keyDown(changes,{key:'ArrowRight'});
  const activityTab=screen.getByRole('tab',{name:'Aktivita'});
  expect(document.activeElement).toBe(activityTab);
  expect(activityTab.getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('button',{name:'Starší aktivita'}));
  await screen.findByRole('alert');
  expect(screen.getByText('Starší aktivitu nelze načíst. Zkuste to znovu.')).toBeTruthy();
  fireEvent.keyDown(activityTab,{key:'End'});
  expect(screen.getByRole('tab',{name:'Kontext'}).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('alert').textContent).toContain('Starší aktivitu');
});
