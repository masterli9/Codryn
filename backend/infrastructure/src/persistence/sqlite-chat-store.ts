import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { ChatStore, Clock, IdGenerator } from '@codryn/core';
import { r3ChatSchema, r3TitleSchema, r3RunViewSchema, uuidSchema } from '@codryn/shared';
import type { R3Chat, Uuid } from '@codryn/shared';
import {desktopPhase,parseJson} from './r3-sqlite-helpers.js';
const chatSelection=`SELECT c.*,j.state AS agent_state,a.state AS agent_phase,j.failure_json
 FROM chats c LEFT JOIN desktop_jobs j ON j.rowid=(SELECT rowid FROM desktop_jobs WHERE chat_id=c.id
 ORDER BY CASE WHEN state IN ('queued','running','stopping') THEN 0 ELSE 1 END,created_at DESC,rowid DESC LIMIT 1)
 LEFT JOIN agent_runs a ON a.run_id=j.run_id`;
function chatView(row:Record<string,SQLOutputValue>):R3Chat {
  const failure=r3RunViewSchema.shape.failure.parse(row.failure_json==null?null:parseJson(row.failure_json));
  return r3ChatSchema.parse({id:row.id,projectId:row.project_id,title:row.title,archived:row.archived===1,createdAt:row.created_at,
    agent:row.agent_state?{state:row.agent_state,phase:desktopPhase(row.agent_phase,failure)}:null});
}
export class SqliteChatStore implements ChatStore {
  constructor(private readonly database: DatabaseSync, private readonly clock: Clock, private readonly ids: IdGenerator) {}
  async create(projectId: Uuid, title: string): Promise<R3Chat> {
    const chat = r3ChatSchema.parse({ id: this.ids.next(), projectId, title: r3TitleSchema.parse(title), archived: false, createdAt: this.clock.now(),agent:null });
    this.database.prepare('INSERT INTO chats(id,project_id,title,archived,created_at,updated_at) VALUES(?,?,?,0,?,?)').run(chat.id, projectId, chat.title, chat.createdAt, chat.createdAt);
    return chat;
  }
  async get(chatId: Uuid): Promise<R3Chat | null> {
    const row = this.database.prepare(chatSelection+' WHERE c.id=?').get(uuidSchema.parse(chatId));
    return row ? chatView(row) : null;
  }
  async list(projectId: Uuid, archived: boolean): Promise<readonly R3Chat[]> {
    return this.database.prepare(chatSelection+' WHERE c.project_id=? AND c.archived=? ORDER BY c.created_at,c.id').all(uuidSchema.parse(projectId), archived ? 1 : 0).map(chatView);
  }
  async rename(chatId: Uuid, title: string): Promise<void> {
    if (!this.database.prepare('UPDATE chats SET title=?,updated_at=? WHERE id=?').run(r3TitleSchema.parse(title), this.clock.now(), uuidSchema.parse(chatId)).changes) throw new Error('R3_NOT_FOUND');
  }
  async archive(chatId: Uuid): Promise<void> {
    if (!this.database.prepare('UPDATE chats SET archived=1,updated_at=? WHERE id=?').run(this.clock.now(), uuidSchema.parse(chatId)).changes) throw new Error('R3_NOT_FOUND');
  }
}
