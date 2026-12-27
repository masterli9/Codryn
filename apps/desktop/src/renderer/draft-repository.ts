import type {R3Draft,R3DraftView} from '@codryn/shared';
export interface DraftStorage{load(chatId:string):Promise<R3DraftView>;save(chatId:string,draft:R3Draft|null,expectedRevision:number):Promise<R3DraftView>}
interface Entry{revision:number;view:R3DraftView;ready:Promise<R3DraftView>;tail:Promise<unknown>}
/** Serializes edits per chat, including deletion, without blocking other chats. */
export class DraftRepository{
 private readonly entries=new Map<string,Entry>();
 constructor(private readonly storage:DraftStorage){}
 private entry(chatId:string):Entry{
  const found=this.entries.get(chatId);if(found)return found;
  const entry:Entry={revision:0,view:{revision:0,draft:null},ready:Promise.resolve({revision:0,draft:null}),tail:Promise.resolve()};
  entry.ready=this.storage.load(chatId).then(view=>{entry.revision=view.revision;entry.view=view;return view;}).catch(error=>{if(this.entries.get(chatId)===entry)this.entries.delete(chatId);throw error;});
  this.entries.set(chatId,entry);return entry;
 }
 load(chatId:string){const entry=this.entry(chatId);return entry.tail.catch(()=>undefined).then(()=>entry.ready).then(()=>entry.view);}
 save(chatId:string,draft:R3Draft|null):Promise<R3DraftView>{
  const entry=this.entry(chatId);
  const saved=entry.tail.catch(()=>undefined).then(async()=>{await entry.ready;const view=await this.storage.save(chatId,draft,entry.revision);entry.revision=view.revision;entry.view=view;return view;});
  entry.tail=saved;return saved;
 }
}
