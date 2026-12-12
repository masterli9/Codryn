import { expect,it,vi } from 'vitest';
import { R3ProjectService } from '../src/desktop/project-service.js';
import type { ProjectBaseline } from '../src/changes/project-baseline.js';
it('resolves a canonical available root without rescanning Git and rejects replaced roots',async()=>{
  const inspect=vi.fn(async()=>({mode:'non-git' as const,reason:'not_repository' as const})),canonicalize=vi.fn(async()=>({root:'C:\\project',identity:'c:\\project'})),service=new R3ProjectService({store:{get:async()=>({id:'p',displayName:'P',available:true,mode:'git',limitations:[]}),root:async()=> 'C:\\project',list:vi.fn(),remember:vi.fn(),recordOpenedGitMode:vi.fn()},ids:{next:()=> 'id'},canonicalizeRoot:canonicalize,openWorkspace:vi.fn(),inspectGit:inspect});
  expect(await service.root('p')).toBe('C:\\project');expect(inspect).not.toHaveBeenCalled();canonicalize.mockResolvedValueOnce({root:'C:\\other',identity:'c:\\other'});await expect(service.root('p')).rejects.toThrow('R3_PROJECT_UNAVAILABLE');
});

it('records only a completed opening and distinguishes Git unavailability', async () => {
  const project = { id: 'p', displayName: 'Project', available: true, mode: 'non-git' as const, limitations: [] };
  const recordOpenedGitMode = vi.fn();
  const onOpened = vi.fn();
  const baseline: ProjectBaseline = { mode: 'non-git', reason: 'git_unavailable' };
  const inspectGit = vi.fn(async () => baseline);
  const service = new R3ProjectService({
    store: {
      remember: async () => project,
      get: async () => project,
      list: async () => [project],
      root: async () => 'project',
      recordOpenedGitMode
    },
    ids: { next: () => 'p' },
    canonicalizeRoot: async (root) => ({ root, identity: root }),
    openWorkspace: async () => 'p',
    inspectGit,
    onOpened
  });
  const signal = new AbortController().signal;
  expect(await service.open('project', signal)).toMatchObject({ available: true, mode: 'git-unavailable' });
  expect(recordOpenedGitMode).toHaveBeenCalledExactlyOnceWith('p', 'git-unavailable');
  expect(onOpened).toHaveBeenCalledTimes(1);

  inspectGit.mockRejectedValueOnce(new Error('inspection failed'));
  expect(await service.open('project', signal)).toMatchObject({ available: false });

  const cancelled = new AbortController();
  inspectGit.mockImplementationOnce(async () => {
    cancelled.abort();
    return baseline;
  });
  await expect(service.open('project', cancelled.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(recordOpenedGitMode).toHaveBeenCalledTimes(1);
  expect(onOpened).toHaveBeenCalledTimes(1);
});
