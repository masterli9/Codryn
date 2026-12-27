// @vitest-environment jsdom
import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import type {R3Chat} from '@codryn/shared';
import {AgentStatus,agentPresentation} from '../src/renderer/components/agent-status.js';
afterEach(cleanup);
it.each([
 [null,'idle','Připraven'],
 [{state:'queued',phase:null},'waiting','Čeká'],
 [{state:'running',phase:'preparing_context'},'working','Pracuje'],
 [{state:'running',phase:'executing_tool'},'working','Pracuje'],
 [{state:'running',phase:'verifying'},'working','Pracuje'],
 [{state:'running',phase:'waiting_for_model'},'waiting','Čeká'],
 [{state:'running',phase:'waiting_for_approval'},'waiting','Čeká'],
 [{state:'running',phase:'waiting_for_user_input'},'waiting','Čeká'],
 [{state:'stopping',phase:'executing_tool'},'working','Pracuje'],
 [{state:'running',phase:'completed'},'working','Pracuje'],
 [{state:'finished',phase:'completed'},'finished','Skončil'],
 [{state:'finished',phase:'cancelled'},'idle','Zastaven'],
 [{state:'interrupted',phase:'executing_tool'},'paused','Přerušeno'],
 [{state:'interrupted',phase:'cancelled'},'idle','Zastaven'],
 [{state:'interrupted',phase:'failed'},'error','Chyba'],
] as const)('presents backend state %j with a distinct text and visual category',(run,kind,label)=>{
 expect(agentPresentation(run)).toMatchObject({kind,label});
});
it('does not present a stale completion as current or claim verified success',()=>{
 const run:R3Chat['agent']={state:'finished',phase:'completed'};
 expect(agentPresentation(run,true)).toMatchObject({kind:'unknown',label:'Stav nedostupný'});
 expect(agentPresentation(run,false,true).detail).toBe('Načítání stavu');
 render(<AgentStatus run={run} live/>);
 expect(screen.getByRole('status').textContent).toContain('Ověření výsledku najdete v detailu');
});
it('keeps waiting details accessible in compact chat rows without a live region per row',()=>{
 render(<AgentStatus compact run={{state:'running',phase:'waiting_for_user_input'}}/>);
 expect(screen.getByText('Čeká').parentElement?.textContent).toContain('Na doplnění zadání');
 expect(screen.queryByRole('status')).toBeNull();
});
