import { extractFile } from '@electron/asar';
import { dirname, join } from 'node:path';
import type { Session } from 'node:inspector';
import type { ElectronApplication } from 'playwright';

/** Opt-in local diagnostic. No raw paths, task text or error messages leave main. */
export async function installWorkspaceProbe(app: ElectronApplication, executable: string) {
  const source = extractFile(join(dirname(executable), 'resources', 'app.asar'), join('.webpack', 'main', 'index.cjs')).toString('utf8');
  // Fail closed on a different bundle; never guess local names in another build.
  const marker = 'async run(e,t,n,r){n.throwIfAborted();let i=this.states.get(e);';
  const start = source.indexOf(marker);
  if (start < 0 || start !== source.lastIndexOf(marker)) throw new Error('R5_WORKSPACE_PROBE_MARKER');
  const offset = start + marker.indexOf('{') + 1;
  const condition = `(()=>{const q=globalThis.codrynR5QueueTrace;if(q.records.length>=2000){q.overflow=true;return false}
    if(!q.keys.has(e))q.keys.set(e,q.keys.size+1);
    const record={id:q.records.length+1,resource:q.keys.get(e),mode:t,requestedAt:performance.now(),
      callers:Array.from((new Error().stack??'').matchAll(/index[.]cjs:(\\d+):(\\d+)/g)).slice(0,8).map(m=>({line:Number(m[1]),column:Number(m[2])}))};
    q.records.push(record);const signal=n,action=r;
    const aborted=()=>{record.abortedAt=performance.now();record.abortKind=['AbortError','TimeoutError','Error'].includes(signal.reason?.name)?signal.reason.name:'other'};
    if(signal.aborted)aborted();else signal.addEventListener('abort',aborted,{once:true});
    r=async()=>{record.grantedAt=performance.now();try{return await action()}finally{record.finishedAt=performance.now();signal.removeEventListener('abort',aborted)}};
    return false})()`;
  await app.evaluate(async (_, point) => {
    const inspector = process.getBuiltinModule('node:inspector');
    if (!inspector?.Session) throw new Error('R5_WORKSPACE_PROBE_UNAVAILABLE');
    const session = new inspector.Session(); session.connect();
    Reflect.set(globalThis, 'codrynR5QueueTrace', { keys: new Map(), records: [], overflow: false });
    try {
      await new Promise<void>((done, fail) => session.post('Debugger.enable', error => error ? fail(error) : done()));
      const count = await new Promise<number>((done, fail) => session.post('Debugger.setBreakpointByUrl', {
        ...point, urlRegex: 'index[.]cjs$'
      }, (error, result) => error ? fail(error) : done(result.locations.length)));
      if (count !== 1) throw new Error('R5_WORKSPACE_PROBE_UNRESOLVED');
      Reflect.set(globalThis, 'codrynR5QueueSession', session);
    } catch (error) {
      session.disconnect(); Reflect.deleteProperty(globalThis, 'codrynR5QueueTrace'); throw error;
    }
  }, { lineNumber: source.slice(0, offset).split('\n').length - 1,
    columnNumber: offset - source.lastIndexOf('\n', offset) - 1, condition });
}

export async function finishWorkspaceProbe(app: ElectronApplication) {
  return app.evaluate(() => {
    const session = Reflect.get(globalThis, 'codrynR5QueueSession') as Session | undefined;
    if (!session) throw new Error('R5_WORKSPACE_PROBE_NOT_INSTALLED');
    try {
      const trace = Reflect.get(globalThis, 'codrynR5QueueTrace') as { records: unknown[]; overflow: boolean };
      return { records: trace.records, overflow: trace.overflow };
    } finally {
      session.disconnect();
      Reflect.deleteProperty(globalThis, 'codrynR5QueueSession');
      Reflect.deleteProperty(globalThis, 'codrynR5QueueTrace');
    }
  });
}
