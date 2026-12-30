import { useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState } from 'react';
import type { R3ChangeView,R3RunDetail,R3Snapshot,R3OutputPage } from '@codryn/shared';
import type { R3Client } from '../r3-client.js';
import { Dialog } from './dialog.js';
import { Icon } from './icon.js';
import { ActivityLog } from './activity-log.js';
import { ContextAudit } from './context-audit.js';
const commandLabels={running:'Probíhá',succeeded:'Prošlo',failed:'Selhalo',timed_out:'Vypršel časový limit',cancelled:'Zastaveno',termination_failed:'Zastavení nepotvrzeno'};
const providerLabels={auth:'Přihlášení nebo klíč',rate_limit:'Limit služby',timeout:'Vypršel časový limit',interrupted:'Přerušené spojení',invalid_tool_call:'Neplatný požadavek nástroje',provider:'Chyba poskytovatele'};
const verificationLabels={verified:'Ověřeno',partially_verified:'Částečně ověřeno',unverified:'Neověřeno',stale:'Zastaralé ověření'};
export function RunDetail({client,snapshot,detail,busy,refresh,close}:{client:R3Client;snapshot:R3Snapshot;detail:R3RunDetail|null;busy:boolean;refresh:()=>Promise<void>;close:()=>void}){
  const current=detail??snapshot,[view,setView]=useState<R3ChangeView|null>(null),[error,setError]=useState<string|null>(null),[pending,setPending]=useState(false),[confirm,setConfirm]=useState<{entryId?:string}|null>(null),[output,setOutput]=useState<R3OutputPage|null>(null),[older,setOlder]=useState(current.activity),[before,setBefore]=useState(current.beforeActivitySequence);
  const [diffError,setDiffError]=useState<string|null>(null);
  const [tab,setTab]=useState<'changes'|'activity'|'context'>('changes');
  const tabs=[{id:'changes',label:'Změny'},{id:'activity',label:'Aktivita'},{id:'context',label:'Kontext'}] as const;
  const tabPrefix=useId(),body=useRef<HTMLDivElement>(null);
  const selectTab=(next:typeof tab)=>{setTab(next);if(body.current)body.current.scrollTop=0;};
  const action=useRef<string|null>(null),setId=current.changes?.setId,scope=`${snapshot.chat.id}:${current.run?.requestId??'none'}:${detail?'history':'current'}`,activityScope=useRef(scope),activityEpoch=useRef(0),paging=useRef(false),[loadingOlder,setLoadingOlder]=useState(false),loadedPage=useRef(false);
  useEffect(()=>{++activityEpoch.current;activityScope.current=scope;paging.current=false;loadedPage.current=false;setLoadingOlder(false);setOlder([]);setBefore(null);setOutput(null);setConfirm(null);setError(null);action.current=null;return ()=>{++activityEpoch.current;};},[scope]);
  useEffect(()=>{setOlder(items=>[...new Map([...items,...current.activity].map(item=>[item.eventId,item])).values()].sort((a,b)=>a.sequence-b.sequence));if(!loadedPage.current)setBefore(current.beforeActivitySequence);},[current.activity,current.beforeActivitySequence,scope]);
  const readOlder=async()=>{if(paging.current||before===null||!current.run)return;const epoch=activityEpoch.current,owner=scope;paging.current=true;setLoadingOlder(true);try{const page=await client.call('run.activity',{chatId:snapshot.chat.id,targetRequestId:current.run.requestId,beforeSequence:before});if(epoch!==activityEpoch.current||owner!==activityScope.current)return;loadedPage.current=true;setOlder(items=>[...new Map([...page.items,...items].map(item=>[item.eventId,item])).values()].sort((a,b)=>a.sequence-b.sequence));setBefore(page.beforeSequence);}catch{if(epoch===activityEpoch.current)setError('Starší aktivitu nelze načíst. Zkuste to znovu.');}finally{if(epoch===activityEpoch.current){paging.current=false;setLoadingOlder(false);}}};
  const chatId=snapshot.chat.id;
  const reads=useMemo(()=>({active:null as Promise<boolean>|null,dirty:false,disposed:false}),[client,chatId,setId]);
  useLayoutEffect(()=>{
    reads.disposed=false;
    setPending(false);
    setConfirm(null);
    return ()=>{reads.disposed=true;};
  },[reads]);
  const readDiff=useCallback(()=>{
    if(reads.disposed)return Promise.resolve(false);
    setView(null);
    setDiffError(null);
    if(!setId)return Promise.resolve(false);
    if(reads.active){
      reads.dirty=true;
      return reads.active;
    }
    // A newer cursor or explicit reload supersedes the current result. Drain it
    // before issuing one fresh read for all requests received in the meantime.
    const load=async()=>{
      while(!reads.disposed){
        reads.dirty=false;
        try{
          const value=await client.call('changes.diff',{chatId,setId});
          if(reads.disposed||reads.dirty)continue;
          reads.active=null;
          setView(value);
          return true;
        }catch(error){
          if(reads.disposed||reads.dirty)continue;
          reads.active=null;
          setDiffError(error instanceof Error?error.message:'Změny nejsou dostupné.');
          return false;
        }
      }
      return false;
    };
    reads.active=load();
    return reads.active;
  },[client,chatId,setId,reads]);
  useLayoutEffect(()=>{void readDiff();},[readDiff,snapshot.cursor]);
  const reload=async()=>{
    if(await readDiff()&&!reads.disposed){
      try{await refresh();}
      catch{if(!reads.disposed)setError('Aktuální detail nelze načíst.');}
    }
  };
  const revert=async()=>{
    if(!view||!confirm||pending)return;
    setPending(true);
    setError(null);
    action.current??=crypto.randomUUID();
    try{
      const result=await client.call('changes.revert',{requestId:action.current,chatId,setId:view.summary.setId,expectedSetSequence:view.observedSetSequence,expectedWorkspaceRevision:view.workspaceRevision,...confirm});
      if(reads.disposed)return;
      action.current=null;
      setConfirm(null);
      await reload();
      if(!reads.disposed&&result.status!=='reverted')setError(result.status==='conflicted'?'Návrat se nepodařilo dokončit. Některé změny mohou být vrácené; načtěte aktuální detail.':'Návrat vyžaduje bezpečnou obnovu.');
    }catch(error){
      if(!reads.disposed)setError(error instanceof Error?error.message:'Návrat selhal.');
    }finally{
      if(!reads.disposed)setPending(false);
    }
  };
  const askRevert=(entryId?:string)=>{action.current=null;setConfirm(entryId?{entryId}:{});};
  const verification=current.verification;
  return <><aside className="detail" aria-label="Detail běhu"><header><h2>Změny a kontrola</h2><button onClick={close} aria-label="Zavřít detail"><Icon name="close"/></button></header><div className="detail-tabs" role="tablist" aria-label="Obsah detailu běhu" onKeyDown={event=>{
    const index=tabs.findIndex(item=>item.id===tab);
    const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
    const target=tabs[next];
    if(!target)return;
    event.preventDefault();selectTab(target.id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }}>{tabs.map(item=><button key={item.id} id={`${tabPrefix}-${item.id}`} role="tab" type="button" aria-selected={tab===item.id} aria-controls={`${tabPrefix}-${item.id}-panel`} tabIndex={tab===item.id?0:-1} onClick={()=>selectTab(item.id)}>{item.label}</button>)}</div><div className="detail-body" ref={body}>{detail&&<p className="status">Historický běh · {detail.run.requestId.slice(0,8)}</p>}{error&&<p role="alert" className="error">{error}</p>}{current.run?.failure&&<p role="status" className="error">{current.run.failure.code}: {current.run.failure.message}</p>}<div role="tabpanel" tabIndex={0} id={`${tabPrefix}-changes-panel`} aria-labelledby={`${tabPrefix}-changes`} hidden={tab!=='changes'}><section><h3>Aktuální ověření</h3><span className="status" data-verification={verification?.status??'unverified'}>{verification?verificationLabels[verification.status]:'Bez ověření'}</span><p>{verification?.reason??'Zatím není potvrzený výsledek kontroly.'}</p>{verification&&<><p className="meta">Čerstvost: {verification.freshness==='current'?'aktuální':'nedostupná'}{verification.observedAt&&<> · <time title={verification.observedAt} dateTime={verification.observedAt}>{new Date(verification.observedAt).toLocaleString('cs-CZ')}</time></>}</p>{verification.checks.map(check=><details key={check.record.id}><summary>{check.record.kind==='typecheck'?'Kontrola typů':'Testy'} · {check.record.stale?'zastaralé':check.record.result==='passed'?'prošlo':check.record.result==='failed'?'selhalo':'bez důkazu'} · revize {check.record.revision}</summary><pre>{[check.record.command.executable,...check.record.command.args].join(' ')}{'\n'}{check.record.command.cwd}</pre><p>Pokryté soubory: {check.coveredPaths.join(', ')||'žádné'}</p><p>Trvání: {check.durationMs===null?'neznámé':`${check.durationMs} ms`}</p></details>)}{verification.uncoveredPaths.length>0&&<p>Nepokryto: {verification.uncoveredPaths.join(', ')}</p>}{verification.missingChecks.map(text=><p key={text}>{text}</p>)}</>}</section>
    <section><h3>Změny tohoto běhu</h3>{!setId?<p>Běh nemá sadu změn.</p>:!view?(diffError!==null?<p role="alert" className="error">{diffError}</p>:<p>Načítání změn…</p>):<><p className="meta">Sada {view.summary.setId.slice(0,8)} · revize {view.workspaceRevision}</p>{view.baseline.mode==='non-git'?<p>Projekt bez Gitu · návrat používá evidenci změn Codrynu.</p>:<details><summary>Výchozí Git stav</summary><p>Větev {view.baseline.branch??'bez větve'} · {view.baseline.head??'bez commitu'}</p>{view.baseline.status.map(item=><p key={item.path}>{item.xy} {item.path}</p>)}{view.baseline.conflicts.length>0&&<p>Výchozí konflikty: {view.baseline.conflicts.join(', ')}</p>}</details>}{view.diffs.length===0&&<p>Sada neobsahuje žádné změny k zobrazení.</p>}{view.diffs.map(file=><article key={file.path}><h4>{file.path} · {file.status==='conflicted'?'konflikt':file.status==='reverted'?'vráceno':'změněno'}</h4><pre className="diff">{file.lines.map((line,index)=><span className={line.kind} key={index}>{line.kind==='added'?'+':line.kind==='removed'?'−':' '} {line.text}{'\n'}</span>)}</pre>{file.truncated&&<p>Zobrazení diffu je zkrácené.</p>}</article>)}{view.entries.filter(entry=>entry.kind==='patch'&&!view.entries.some(revert=>revert.reversesId===entry.id)).map(entry=><div className="entry" key={entry.id}><span>{entry.sequence} · {entry.path}</span><button disabled={busy||pending||view.summary.recoveryRequired||!snapshot.project.available} onClick={()=>askRevert(entry.id)}>Vrátit změnu</button></div>)}<div className="actions detail-actions"><button disabled={busy||pending||view.summary.recoveryRequired||!snapshot.project.available||view.diffs.every(file=>file.status==='reverted')} onClick={()=>askRevert()}>Vrátit celou sadu</button><button disabled={pending} onClick={()=>void reload().catch(()=>setError('Aktuální detail nelze načíst.'))}>Načíst aktuální detail</button></div>{busy&&<p>Nejprve zastavte nebo dokončete aktivní běh.</p>}</>}</section>
    </div><div role="tabpanel" tabIndex={0} id={`${tabPrefix}-activity-panel`} aria-labelledby={`${tabPrefix}-activity`} hidden={tab!=='activity'}>
    <section><h3>Příkazy</h3>{current.commands.length===0&&<p>Žádné příkazy.</p>}{current.commands.map(command=><details key={command.callId} open={command.status==='running'}><summary>{commandLabels[command.status]} · {command.durationMs===null?'probíhá':`${command.durationMs} ms`}</summary><pre>{[command.executable,...command.args].join(' ')}{'\n'}{command.cwd}</pre><p>Návratový kód: {command.exitCode??'—'} · strom procesů: {command.treeStopped===true?'zastaven':command.treeStopped===false?'nepotvrzeno':'zatím neznámý'}</p><pre>{command.stdoutTail}</pre><pre className="error">{command.stderrTail}</pre>{command.truncated&&<p>Výstup je zkrácený.</p>}{command.outputAvailable&&<button onClick={()=>void client.call('command.output',{chatId:snapshot.chat.id,callId:command.callId,afterSequence:null}).then(setOutput).catch(()=>setError('Výstup není dostupný.'))}>Zobrazit výstup</button>}</details>)}</section>
    <section><h3>Průběh běhu</h3><p className="meta">Načteno {older.length} událostí · {current.commands.length} příkazů. Opakované kroky jsou seskupené; podrobnosti obsahují úplný audit načtené části.</p>{older.length===0&&before===null&&<p>Zatím žádná aktivita.</p>}<ActivityLog items={older}/>{before!==null&&current.run&&<button disabled={loadingOlder} onClick={()=>void readOlder()}>{loadingOlder?'Načítání aktivity…':'Starší aktivita'}</button>}</section>
    </div><div role="tabpanel" tabIndex={0} id={`${tabPrefix}-context-panel`} aria-labelledby={`${tabPrefix}-context`} hidden={tab!=='context'}>
    {current.contextAudit&&<ContextAudit audit={current.contextAudit}/>}
    {current.run&&<section><h3>Parametry běhu</h3><p>{current.run.model.modelId} · {current.run.mode==='demo'?'připravené demo':'OpenAI API'} · {current.run.stepCount}/{current.run.maxSteps} kroků</p><p>Tokeny: {current.run.usage?`${current.run.usage.inputTokens} vstup / ${current.run.usage.outputTokens} výstup`:'neznámé'}</p><p>Cena: neznámá</p>{current.run.providerError&&<p>Chyba služby: {providerLabels[current.run.providerError.category]}{current.run.providerError.retryAfterMs!==null?` · další pokus za ${current.run.providerError.retryAfterMs} ms`:''}</p>}</section>}{!current.contextAudit&&!current.run&&<section><h3>Kontext běhu</h3><p>Zatím není dostupný.</p></section>}</div></div></aside>
    {confirm&&<Dialog title={confirm.entryId?'Vrátit jednu změnu?':'Vrátit celou sadu?'} close={()=>{if(!pending)setConfirm(null);}}><p>Návrat se týká pouze {confirm.entryId?'vybrané evidované změny':'této sady změn'} v tomto chatu. Novější cizí úpravy se chrání kontrolou obsahu.</p><p>Potvrzujete revizi {view?.workspaceRevision}, pořadí sady {view?.observedSetSequence}.</p>{error&&<p role="alert" className="error">{error}</p>}<div className="actions"><button className="primary" disabled={pending||busy} onClick={()=>void revert()}>{pending?'Vracení…':'Potvrdit návrat'}</button><button disabled={pending} onClick={()=>setConfirm(null)}>Zrušit</button></div></Dialog>}
    {output&&<Dialog title="Výstup příkazu" close={()=>setOutput(null)}><pre className="command-output">{output.chunks.map(chunk=><span key={chunk.sequence} className={chunk.stream==='stderr'?'error':''}>{chunk.text}</span>)}</pre>{output.truncated&&<p>Výstup byl zkrácen na uložený limit.</p>}{output.afterSequence!==null&&<button onClick={()=>void client.call('command.output',{chatId:snapshot.chat.id,callId:output.callId,afterSequence:output.afterSequence}).then(setOutput).catch(()=>setError('Další stránka není dostupná.'))}>Další stránka</button>}</Dialog>}
  </>;
}
