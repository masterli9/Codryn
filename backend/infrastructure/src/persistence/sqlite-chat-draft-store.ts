import type {DatabaseSync} from 'node:sqlite';
import type {Clock} from '@codryn/core';
import {r3DraftSchema,r3DraftViewSchema,uuidSchema} from '@codryn/shared';
import type {R3Draft,R3DraftView} from '@codryn/shared';
export class SqliteChatDraftStore{
 constructor(private readonly database:DatabaseSync,private readonly clock:Clock){}
 get(chatId:string):R3DraftView{
  uuidSchema.parse(chatId);if(!this.database.prepare('SELECT 1 FROM chats WHERE id=?').get(chatId))throw new Error('R3_NOT_FOUND');
  const row=this.database.prepare('SELECT revision,draft_json FROM chat_drafts WHERE chat_id=?').get(chatId);
  return r3DraftViewSchema.parse(row?{revision:row.revision,draft:row.draft_json===null?null:JSON.parse(String(row.draft_json))}:{revision:0,draft:null});
 }
 save(chatId:string,draft:R3Draft|null,expectedRevision:number):R3DraftView{
  const view=this.get(chatId);if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER)throw new Error('R3_INPUT_INVALID');
  const value=draft===null?null:r3DraftSchema.parse(draft);
  if(view.revision!==expectedRevision){if(JSON.stringify(view.draft)===JSON.stringify(value))return view;throw new Error('R3_STALE_VIEW');}
  const revision=expectedRevision+1;
  const written=this.database.prepare('INSERT INTO chat_drafts(chat_id,revision,draft_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET revision=excluded.revision,draft_json=excluded.draft_json,updated_at=excluded.updated_at WHERE chat_drafts.revision=?').run(chatId,revision,value===null?null:JSON.stringify(value),this.clock.now(),expectedRevision);
  if(!written.changes)throw new Error('R3_STALE_VIEW');
  return {revision,draft:value};
 }
}
