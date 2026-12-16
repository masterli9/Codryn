import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {it,expect} from 'vitest';
import {openR0Database,runMigrations,SqliteWorkspaceStore,SqliteChatStore} from '../src/index.js';
import {SqliteChatDraftStore} from '../src/persistence/sqlite-chat-draft-store.js';
it('keeps drafts through database reopen, isolates chats and rejects stale deletion',async()=>{
 const root=await mkdtemp(join(tmpdir(),'codryn-drafts-')),path=join(root,'db.sqlite'),clock={now:()=> '2026-12-16T10:00:00Z'};let db=openR0Database(path);
 try{runMigrations(db,clock.now());const project=new SqliteWorkspaceStore(db).open(root,randomUUID()),chats=new SqliteChatStore(db,clock,{next:randomUUID}),chat=await chats.create(project,'A'),other=await chats.create(project,'B');let store=new SqliteChatDraftStore(db,clock);
 const draft={text:'Rozepsaný úkol',references:[]};expect(store.save(chat.id,draft,0).revision).toBe(1);db.close();db=openR0Database(path);store=new SqliteChatDraftStore(db,clock);
 expect(store.get(chat.id).draft).toEqual(draft);expect(store.get(other.id).draft).toBeNull();
 store.save(chat.id,{...draft,text:'Novější koncept'},1);expect(()=>store.save(chat.id,null,1)).toThrow('R3_STALE_VIEW');expect(store.get(chat.id).draft?.text).toBe('Novější koncept');
 expect(store.save(chat.id,null,2)).toEqual({revision:3,draft:null});expect(store.save(chat.id,null,2)).toEqual({revision:3,draft:null});
 expect(()=>store.get(randomUUID())).toThrow('R3_NOT_FOUND');
 }finally{db.close();await rm(root,{recursive:true,force:true});}
});
