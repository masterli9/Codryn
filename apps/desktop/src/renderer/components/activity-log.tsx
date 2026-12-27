import type { R3ActivityView } from '@codryn/shared';
export function ActivityLog({items}:{items:R3ActivityView[]}){
  const groups:R3ActivityView[][]=[];
  for(const item of items){const last=groups[groups.length-1];if(last?.[0]?.summary===item.summary&&last[0].type===item.type)last.push(item);else groups.push([item]);}
  const row=(item:R3ActivityView)=><details key={item.eventId} className="audit-event"><summary>{item.summary}</summary><p className="meta"><time dateTime={item.occurredAt} title={item.occurredAt}>{new Date(item.occurredAt).toLocaleString('cs-CZ')}</time> · {item.type} · #{item.sequence}</p>{item.details.map((value,index)=><p key={index}>{value.label}: {value.value}</p>)}{item.detailsTruncated&&<p>Podrobnosti byly zkráceny.</p>}</details>;
  const highlights=new Map<string,{item:R3ActivityView;count:number}>();
  for(const item of items){
    if(['agent_run.state_changed'].includes(item.type)||item.summary==='Událost běhu')continue;
    const key=`${item.type}:${item.summary}`,previous=highlights.get(key);
    highlights.delete(key);highlights.set(key,{item,count:(previous?.count??0)+1});
  }
  return <div className="activity-log">{highlights.size>0?<ul className="activity-highlights">{[...highlights.values()].slice(-6).map(({item,count})=><li key={item.eventId}><span>{item.summary}{count>1?` · ${count}×`:''}</span>{item.details.filter(detail=>['toolId','path','decision','result'].includes(detail.label)).slice(0,2).map((detail,index)=><span className="meta" key={index}> · {detail.value}</span>)}</li>)}</ul>:items.length>0&&<p>Technické kroky jsou dostupné v úplném auditu.</p>}{items.length>0&&<details className="full-audit"><summary>Úplný audit · {items.length} událostí</summary>{groups.map(group=>{const first=group[0];if(!first)return null;return group.length===1?row(first):<details className="audit-group" key={first.eventId}><summary>{first.summary} <span className="event-count">{group.length}×</span></summary>{group.map(row)}</details>;})}</details>}</div>;
}
