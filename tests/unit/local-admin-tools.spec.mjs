import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openStore } from '../../src/backend/db.mjs';

// These CLI tests supply their own database, environment and command-line arguments.
vi.mock('node:process', async importOriginal => ({...await importOriginal(),loadEnvFile:() => {}}));

describe('Công cụ quản trị dữ liệu trên máy', () => {
  const parent = resolve('.runtime/tmp'), originalArgv = process.argv;
  let folder, source, destination, log;
  beforeEach(() => {
    mkdirSync(parent,{recursive:true});
    folder = mkdtempSync(join(parent,'pa5-admin-'));
    source = join(folder,'fixture.sqlite');
    destination = join(folder,'backup');
    vi.stubEnv('TROZY_DB_PATH',source);
    vi.stubEnv('TROZY_DATA_KEY','ab'.repeat(32));
    log = vi.spyOn(console,'log').mockImplementation(() => {});
    vi.resetModules();
  });
  afterEach(() => {
    process.argv = originalArgv;
    vi.unstubAllEnvs();
    log.mockRestore();
    if (dirname(folder)!==parent || !basename(folder).startsWith('pa5-admin-')) throw Error('Unexpected test directory');
    for (const path of [join(destination,'backup.json'),join(destination,'.trozy-data-key'),join(destination,'trozy.sqlite'),
      source,source+'-wal',source+'-shm',join(folder,'.trozy-data-key')]) if(existsSync(path)) unlinkSync(path);
    if (existsSync(destination)) rmdirSync(destination);
    rmdirSync(folder);
  });
  it.each([true,false])('Khôi phục được cơ sở dữ liệu sao lưu và ghi đúng nguồn khóa (khóa môi trường = %s)', async external => {
    const db = new DatabaseSync(source);
    try { db.exec("CREATE TABLE roster(name TEXT); INSERT INTO roster VALUES('Phòng thử')"); } finally { db.close(); }
    if (!external) {
      vi.stubEnv('TROZY_DATA_KEY',undefined);
      writeFileSync(join(folder,'.trozy-data-key'),'synthetic-test-data-key');
    }
    process.argv = [...originalArgv.slice(0,2),destination];
    await import('../../src/backend/backup.mjs');
    const manifest = JSON.parse(readFileSync(join(destination,'backup.json'),'utf8'));
    expect(manifest).toMatchObject({format:'trozy-full-backup-v1',database:'trozy.sqlite',encryptionKey:external?'external-env':'.trozy-data-key'});
    if (!external) expect(readFileSync(join(destination,'.trozy-data-key'),'utf8')).toBe('synthetic-test-data-key');
    const copy = new DatabaseSync(join(destination,manifest.database),{readOnly:true});
    try { expect(copy.prepare('SELECT name FROM roster').get().name).toBe('Phòng thử'); } finally { copy.close(); }
    vi.resetModules();
    await expect(import('../../src/backend/backup.mjs')).rejects.toThrow(/đã có bản sao lưu/);
  });
  it('Hộp thư phát triển lọc đúng địa chỉ, hiển thị OTP, liên kết thử và trạng thái rỗng', async () => {
    const store = openStore(source);
    try {
      const insert = store.db.prepare('INSERT INTO mail_outbox(id,email,kind,token,created_at) VALUES(?,?,?,?,?)');
      insert.run('1','test@example.test','verify','sample-link','2026-01-01');
      insert.run('2','test@example.test','reset','012345','2026-01-02');
      insert.run('3','other@example.test','reset','654321','2026-01-03');
    } finally {store.close();}
    process.argv = [...originalArgv.slice(0,2),'test@example.test'];
    await import('../../src/backend/outbox.mjs');
    expect(log.mock.calls.map(([line]) => line)).toEqual([expect.stringContaining('OTP: 012345'),expect.stringContaining('action=verify&token=sample-link')]);
    log.mockClear();
    vi.resetModules();
    process.argv[2] = 'empty@example.test';
    await import('../../src/backend/outbox.mjs');
    expect(log).toHaveBeenCalledWith('Hộp thư phát triển chưa có thư.');
  });
});
