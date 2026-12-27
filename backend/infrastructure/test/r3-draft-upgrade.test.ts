import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { migrations, openDesktopDatabase, openR0Database, SqliteChatStore, SqliteWorkspaceStore } from '../src/index.js';
import { SqliteChatDraftStore } from '../src/persistence/sqlite-chat-draft-store.js';

it('upgrades a version 17 database with backup, intact chats and checksums, and durable drafts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r5-draft-upgrade-'));
  const now = '2026-12-27T20:00:00Z', clock = { now: () => now };
  let database = openR0Database(join(root, 'codryn.sqlite'));
  try {
    const legacy = migrations.filter(migration => migration.version <= 17);
    expect(legacy.map(migration => migration.version)).toEqual(Array.from({ length: 18 }, (_, version) => version));
    for (const migration of legacy) {
      database.exec(migration.sql);
      database.prepare('INSERT INTO schema_migrations VALUES (?, ?, ?, ?)').run(migration.version, migration.name, migration.checksum, now);
    }
    const ledger = database.prepare('SELECT * FROM schema_migrations ORDER BY version').all();
    const project = new SqliteWorkspaceStore(database).open(root, randomUUID());
    const chat = await new SqliteChatStore(database, clock, { next: randomUUID }).create(project, 'Existing chat');
    database.close();

    const upgraded = await openDesktopDatabase(root);
    database = upgraded.database;
    expect(database.prepare('SELECT * FROM schema_migrations WHERE version <= 17 ORDER BY version').all()).toEqual(ledger);
    expect(database.prepare('SELECT MAX(version) AS version FROM schema_migrations').get()?.version).toBe(18);
    expect(database.prepare('SELECT title FROM chats WHERE id=?').get(chat.id)?.title).toBe('Existing chat');
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    const draft = { text: 'Preserved draft after consolidation', references: [] };
    expect(new SqliteChatDraftStore(database, clock).save(chat.id, draft, 0).revision).toBe(1);
    upgraded.close();

    const files = (await readdir(join(root, 'backups'))).filter(file => file.endsWith('.sqlite'));
    expect(files).toHaveLength(1);
    const filename = files[0];
    if (filename === undefined) throw new Error('UPGRADE_BACKUP_MISSING');
    const backup = new DatabaseSync(join(root, 'backups', filename), { readOnly: true, allowExtension: false });
    try {
      expect(backup.prepare('SELECT * FROM schema_migrations ORDER BY version').all()).toEqual(ledger);
      expect(backup.prepare('SELECT title FROM chats WHERE id=?').get(chat.id)?.title).toBe('Existing chat');
      expect(backup.prepare("SELECT name FROM sqlite_master WHERE name='chat_drafts'").get()).toBeUndefined();
      expect(backup.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
      expect(backup.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    } finally { backup.close(); }

    const reopened = await openDesktopDatabase(root);
    database = reopened.database;
    expect(new SqliteChatDraftStore(database, clock).get(chat.id)).toEqual({ revision: 1, draft });
    expect((await readdir(join(root, 'backups'))).filter(file => file.endsWith('.sqlite'))).toEqual(files);
    reopened.close();
  } finally {
    if (database.isOpen) database.close();
    await rm(root, { recursive: true, force: true });
  }
});
