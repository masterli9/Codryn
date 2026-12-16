export function MessageBody({text}:{text:string}){
  const sections=text.split(/(```[^\n]*\n[\s\S]*?```)/gu);
  return <div className="message-body">{sections.map((section,index)=>section.startsWith('```')?<pre key={index}><code>{section.replace(/^```[^\n]*\n/u,'').replace(/```$/u,'')}</code></pre>:section.split(/\n\s*\n/u).filter(Boolean).map((paragraph,part)=><p key={`${index}-${part}`}>{paragraph}</p>))}</div>;
}
