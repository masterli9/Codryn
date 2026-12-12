// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { GitSnapshot } from '@codryn/shared';
import { GitPanel } from '../src/renderer/components/git-panel.js';
import { R3Client } from '../src/renderer/r3-client.js';

afterEach(cleanup);
const unstagedFile = { path: 'src.ts', side: 'unstaged', status: 'M', actionable: true } satisfies GitSnapshot['items'][number];

it('refreshes an externally changed Git snapshot and requires fresh confirmation', async () => {
  const projectId = '11111111-1111-4111-8111-111111111111';
  const initial: GitSnapshot = { mode: 'git', snapshotId: 'a'.repeat(64), projectPrefix: '', head: 'b'.repeat(40),
    branch: 'main', upstream: null, ahead: null, behind: null, branches: ['main'],
    items: [{ ...unstagedFile, side: 'staged' }], limited: false, reason: null, canCommit: true, canSwitch: false };
  const updated: GitSnapshot = { ...initial, snapshotId: 'c'.repeat(64), head: 'd'.repeat(40),
    items: [{ ...unstagedFile, path: 'external.ts', side: 'staged' }] };
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  const call = vi.spyOn(client, 'call').mockResolvedValueOnce(initial).mockResolvedValue(updated);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }) },
    close: { configurable: true, value: vi.fn() }
  });
  vi.useFakeTimers();
  const mounted = render(<GitPanel client={client} projectId={projectId} busy={false} close={vi.fn()} onChange={vi.fn()} />);
  try {
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'M · src.ts' })).toBeDefined();
    fireEvent.change(screen.getByRole('textbox', { name: 'Zpráva commitu' }), { target: { value: 'Zpráva' } });
    const createCommit = () => fireEvent.click(screen.getByRole('button', { name: 'Vytvořit commit' }));
    createCommit();
    expect(screen.getByRole('button', { name: 'Potvrdit commit' })).toBeDefined();

    await act(async () => { await vi.advanceTimersToNextTimerAsync(); });

    expect(call.mock.calls).toEqual([['git.status', { projectId }], ['git.status', { projectId }]]);
    expect(screen.queryByRole('button', { name: 'Potvrdit commit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'M · src.ts' })).toBeNull();
    expect(screen.getByRole('button', { name: 'M · external.ts' })).toBeDefined();
    expect(screen.getByText('· dddddddddd')).toBeDefined();

    createCommit();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Potvrdit commit' })); });
    expect(call).toHaveBeenLastCalledWith('git.commit', { projectId, snapshotId: updated.snapshotId, message: 'Zpráva' });
  } finally {
    mounted.unmount();
    vi.useRealTimers();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});

it.each([
  { reason: 'Před přepnutím větve vyřešte necommitnuté změny v repozitáři.', status: { items: [unstagedFile] } },
  { reason: 'Před přepnutím větve dokončete nebo zastavte aktivní běh.', busy: true, status: { canSwitch: true } },
  { reason: 'Pro přepnutí větve otevřete kořen repozitáře.', status: { projectPrefix: 'nested' } },
  { reason: 'Před přepnutím větve vytvořte první commit.', status: { head: null, branch: 'new' } },
  { reason: 'Vyřešte konflikty v Gitu.', status: { reason: 'Vyřešte konflikty v Gitu.' } }
])('explains why switching branches is blocked: $reason', async ({ busy = false, status, reason }) => {
  const projectId = '11111111-1111-4111-8111-111111111111';
  const ready: GitSnapshot = { mode: 'git', snapshotId: 'a'.repeat(64), projectPrefix: '', head: 'b'.repeat(40),
    branch: 'main', upstream: null, ahead: null, behind: null, branches: ['main', 'other'],
    items: [],
    limited: false, reason: null, canCommit: false, canSwitch: false, ...status };
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  const call = vi.spyOn(client, 'call').mockResolvedValue(ready);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }) },
    close: { configurable: true, value: vi.fn() }
  });
  const mounted = render(<GitPanel client={client} projectId={projectId} busy={busy} close={vi.fn()} onChange={vi.fn()} />);
  try {
    const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Cílová větev', description: reason });
    expect(select.disabled).toBe(false);
    fireEvent.change(select, { target: { value: 'other' } });
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Přepnout větev', description: reason });
    expect(button.disabled).toBe(true);
    expect(screen.getByText(reason)).toBeDefined();
    fireEvent.click(button);
    expect(call.mock.calls.map(([operation]) => operation)).toEqual(['git.status']);
  } finally {
    mounted.unmount();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});

it('shows why Git operations are unavailable when the executable is missing', async () => {
  const reason = 'Program Git není dostupný. Git operace nelze provést.';
  const unavailable: GitSnapshot = { mode: 'unavailable', snapshotId: null, projectPrefix: '', head: null,
    branch: null, upstream: null, ahead: null, behind: null, branches: [], items: [],
    limited: true, reason, canCommit: false, canSwitch: false };
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  vi.spyOn(client, 'call').mockResolvedValue(unavailable);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }) },
    close: { configurable: true, value: vi.fn() }
  });
  const mounted = render(<GitPanel client={client} projectId="11111111-1111-4111-8111-111111111111" busy={false} close={vi.fn()} onChange={vi.fn()} />);
  try {
    const panel = within(screen.getByRole('dialog', { name: 'Lokální Git' }));
    expect(await panel.findByText(reason, { exact: true })).toBe(panel.getByRole('status'));
    expect(panel.queryByRole('button', { name: 'Vytvořit commit' })).toBeNull();
    expect(panel.queryByRole('button', { name: 'Načíst historii' })).toBeNull();
  } finally {
    mounted.unmount();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});

it('renders local upstream divergence and Git statuses and opens each diff from the current snapshot', async () => {
  const snapshotId = 'a'.repeat(64), projectId = '11111111-1111-4111-8111-111111111111';
  const ready: GitSnapshot = { mode:'git',snapshotId,projectPrefix:'',head:'b'.repeat(40),branch:'main',upstream:'tracking',ahead:2,behind:1,
    branches:['main'],items:[
      {path:'changed.ts',side:'staged',status:'M',actionable:false},
      {path:'renamed.ts',originalPath:'original.ts',side:'staged',status:'R',actionable:false},
      {path:'changed.ts',side:'unstaged',status:'M',actionable:false},
      {path:'deleted.ts',side:'unstaged',status:'D',actionable:false},
      {path:'new.ts',side:'untracked',status:'?',actionable:false},
      {path:'conflict.ts',side:'conflict',status:'U',actionable:false}
    ],limited:false,reason:'Vyřešte konflikty v Gitu.',canCommit:false,canSwitch:false };
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  const call = vi.spyOn(client,'call').mockImplementation((async (operation:string,input:{path?:string;side?:string}) => {
    if(operation==='git.diff')return {snapshotId,text:`DIFF:${input.side}:${input.path}`,truncated:false};
    return ready;
  }) as typeof client.call);
  const show = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
  const hide = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: show }, close: { configurable: true, value: hide }
  });
  const mounted = render(<GitPanel client={client} projectId={projectId} busy={false} close={vi.fn()} onChange={vi.fn()} />);
  try {
    await screen.findByText('tracking · před 2 · za 1');
    expect(screen.getByText('main', { selector:'strong' })).toBeDefined();
    expect(screen.getByText(`· ${'b'.repeat(10)}`)).toBeDefined();
    const items = [
      { section:'Připravené', label:'M · changed.ts', path:'changed.ts', side:'staged' },
      { section:'Připravené', label:'R · original.ts → renamed.ts', path:'renamed.ts', side:'staged' },
      { section:'Nepřipravené', label:'M · changed.ts', path:'changed.ts', side:'unstaged' },
      { section:'Nepřipravené', label:'D · deleted.ts', path:'deleted.ts', side:'unstaged' },
      { section:'Nové', label:'? · new.ts', path:'new.ts', side:'untracked' },
      { section:'Konflikty', label:'U · conflict.ts', path:'conflict.ts', side:'conflict' }
    ] as const;
    for (const item of items) {
      const heading = await screen.findByRole('heading', { name:item.section });
      const section = heading.parentElement;
      if (!section) throw new Error(`Missing Git section: ${item.section}`);
      fireEvent.click(within(section).getByRole('button', { name:item.label }));
      await waitFor(() => expect(call).toHaveBeenCalledWith('git.diff', {
        projectId, snapshotId, path:item.path, side:item.side
      }));
      await screen.findByText(`DIFF:${item.side}:${item.path}`);
    }
  } finally {
    mounted.unmount();
    Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype,'close');
  }
});

it('opens a commit from its original history page and renders its full detail', async () => {
  const projectId = '11111111-1111-4111-8111-111111111111', snapshotId = 'a'.repeat(64);
  const head = 'b'.repeat(40), older = 'c'.repeat(40);
  const item = { author: 'Test fixture', at: '2026-12-05T12:00:00Z', parents: [], refs: '' };
  const ready: GitSnapshot = { mode: 'git', snapshotId, projectPrefix: '', head, branch: 'main', upstream: null,
    ahead: null, behind: null, branches: ['main'], items: [], limited: false, reason: null, canCommit: false, canSwitch: true };
  const message = 'Older subject\n\nBody line one.\nBody line two.';
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  const call = vi.spyOn(client, 'call').mockImplementation((async (operation: string, input: { cursor?: number }) => {
    if (operation === 'git.history') return input.cursor === 0
      ? { snapshotId, commits: [{ ...item, hash: head, title: 'Recent subject' }], next: 20 }
      : { snapshotId, commits: [{ ...item, hash: older, title: 'Older subject' }], next: null };
    if (operation === 'git.commitFiles') return { snapshotId, paths: ['src.ts'], truncated: true, message, messageTruncated: true };
    return ready;
  }) as typeof client.call);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }) },
    close: { configurable: true, value: vi.fn() }
  });
  const mounted = render(<GitPanel client={client} projectId={projectId} busy={false} close={vi.fn()} onChange={vi.fn()} />);
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Načíst historii' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Další commity' }));
    fireEvent.click(await screen.findByRole('button', { name: `${older.slice(0, 10)} · Older subject` }));
    await waitFor(() => expect(call).toHaveBeenCalledWith('git.commitFiles', { projectId, snapshotId, hash: older, cursor: 20 }));
    const body = await screen.findByText('Older subject Body line one. Body line two.');
    expect(body.textContent).toBe(message);
    expect(screen.getByText('src.ts')).toBeDefined();
    expect(screen.getByText('Zpráva commitu je zkrácená.')).toBeDefined();
    expect(screen.getByText('Seznam souborů je zkrácený.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: `${head.slice(0, 10)} · Recent subject` }));
    await waitFor(() => expect(call).toHaveBeenCalledWith('git.commitFiles', { projectId, snapshotId, hash: head, cursor: 0 }));
  } finally {
    mounted.unmount();
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});

it('keeps an editable staged proposal and requires separate explicit confirmation for commit', async () => {
  const snapshotId = 'a'.repeat(64), projectId = '11111111-1111-4111-8111-111111111111';
  const ready: GitSnapshot = { mode:'git',snapshotId,projectPrefix:'',head:'b'.repeat(40),branch:'main',upstream:null,ahead:null,behind:null,
    branches:['main'],items:[{path:'src.ts',side:'staged',status:'M',actionable:true}],limited:false,reason:null,canCommit:true,canSwitch:false };
  const client = new R3Client({ invoke: vi.fn(), onUpdate: () => () => undefined });
  const call = vi.spyOn(client,'call').mockImplementation((async (operation:string) => {
    if(operation==='git.suggestMessage')return {sourceSnapshotId:snapshotId,message:'Návrh'};
    if(operation==='git.diff')return {snapshotId,text:'+ change',truncated:false};
    return ready;
  }) as typeof client.call);
  const show = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
  const hide = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: show }, close: { configurable: true, value: hide }
  });
  const mounted = render(<GitPanel client={client} projectId={projectId} busy={false} close={vi.fn()} onChange={vi.fn()} />);
  try {
    fireEvent.click(await screen.findByRole('button',{name:'M · src.ts'}));
    await screen.findByText('+ change');
    fireEvent.click(screen.getByRole('button',{name:'Navrhnout zprávu'}));
    const input = await screen.findByDisplayValue('Návrh');
    fireEvent.change(input,{target:{value:'Upravená zpráva'}});
    fireEvent.click(screen.getByRole('button',{name:'Vytvořit commit'}));
    expect(call.mock.calls.some(([operation])=>operation==='git.commit')).toBe(false);
    fireEvent.click(screen.getByRole('button',{name:'Potvrdit commit'}));
    await waitFor(()=>expect(call).toHaveBeenCalledWith('git.commit',{projectId,snapshotId,message:'Upravená zpráva'}));
  } finally {
    mounted.unmount();
    Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype,'close');
  }
});
