import type {R3Chat} from '@codryn/shared';
type Run=R3Chat['agent'];
export function agentPresentation(run:Run,stale=false,loading=false){
 if(stale)return {kind:'unknown',label:'Stav nedostupný',detail:'Poslední stav není aktuálně potvrzený.'};
 if(loading)return {kind:'waiting',label:'Čeká',detail:'Načítání stavu'};
 if(!run)return {kind:'idle',label:'Připraven',detail:'Zatím bez běhu'};
 if(run.state==='stopping')return {kind:'working',label:'Pracuje',detail:'Zastavování'};
 if(run.phase==='failed')return {kind:'error',label:'Chyba',detail:'Běh selhal. Podrobnosti najdete v detailu.'};
 if(run.phase==='cancelled'&&run.state==='interrupted')return {kind:'idle',label:'Zastaven',detail:'Ukončení běhu je potvrzené.'};
 if(run.state==='interrupted')return {kind:'paused',label:'Přerušeno',detail:'Běh byl přerušen. Zkontrolujte dosavadní změny.'};
 if(run.state==='finished')return run.phase==='cancelled'?{kind:'idle',label:'Zastaven',detail:'Ukončení běhu je potvrzené.'}:{kind:'finished',label:'Skončil',detail:'Agent skončil. Ověření výsledku najdete v detailu.'};
 if(run.state==='queued')return {kind:'waiting',label:'Čeká',detail:'Ve frontě'};
 if(run.phase==='waiting_for_approval')return {kind:'waiting',label:'Čeká',detail:'Na schválení příkazu'};
 if(run.phase==='waiting_for_user_input')return {kind:'waiting',label:'Čeká',detail:'Na doplnění zadání'};
 const phases:Record<string,string>={idle:'Příprava běhu',preparing_context:'Příprava kontextu',waiting_for_model:'Čekání na model',executing_tool:'Provádění nástroje',verifying:'Ověřování výsledku',completed:'Dokončování běhu',cancelled:'Ukončování běhu'};
 if(run.phase==='waiting_for_model')return {kind:'waiting',label:'Čeká',detail:'Na odpověď modelu'};
 return {kind:'working',label:'Pracuje',detail:phases[run.phase??'']??'Probíhá běh'};
}
const icons:Record<string,string>={idle:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16',unknown:'M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 18v.1',working:'M20 12a8 8 0 1 1-8-8',waiting:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 7v5l3 2',paused:'M9 6v12M15 6v12',finished:'m5 12 4 4L19 6',error:'M12 3 2 21h20L12 3ZM12 9v5M12 17v.1'};
export function AgentStatus({run,stale=false,loading=false,compact=false,live=false,id}:{run:Run;stale?:boolean;loading?:boolean;compact?:boolean;live?:boolean;id?:string}){
 const status=agentPresentation(run,stale,loading);
 return <span id={id} className={`agent-status${compact?' compact':''}`} data-agent-state={status.kind} title={`${status.label} · ${status.detail}`} role={live?'status':undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[status.kind]}/></svg><span className={compact?'sr-only':undefined}>{status.label}</span>{!compact&&['working','waiting'].includes(status.kind)?<span className="agent-phase"> · {status.detail}</span>:<span className="sr-only"> · {status.detail}</span>}</span>;
}
