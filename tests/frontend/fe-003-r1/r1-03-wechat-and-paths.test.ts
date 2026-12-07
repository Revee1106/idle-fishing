/**
 * FE-003-R1-03 Platform Path, Domain Isolation & Simulated WeChat FilePort Contract Tests.
 *
 * Note: WeChat FileSystemManager tests here run in Node under a strict `wx` simulation and do NOT
 * claim real WeChat DevTools, real device error codes, or real WeChat domain locks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  PlatformFileIoError,
  sanitizeRelativeListDir,
  sanitizeRelativeStoragePath,
  sanitizeStorageDomain,
} from '../../../apps/game-client/assets/scripts/platform/PlatformTypes';
import { WebIndexedDbFilePort } from '../../../apps/game-client/assets/scripts/platform/WebIndexedDbFilePort';
import { WeChatFsFilePort } from '../../../apps/game-client/assets/scripts/platform/WeChatFsFilePort';
import { assembleProductionApplication } from '../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly';
import { RuntimeIdentityProvider } from '../../../apps/game-client/assets/scripts/platform/RuntimeIdentityProvider';
import { buildValidatedDevConfigPack } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';

describe('FE-003-R1-03 Strict Path & Domain Contract Tests', () => {
  it('sanitizeStorageDomain & sanitizeRelativeStoragePath reject whitespace, slashes, dot segments, and aliases without auto-fixing', () => {
    for (const validDomain of ['prod.web.main', 'alpha', 'alpha1', 'alpha.sub', 'dev_fe003-1']) {
      assert.equal(sanitizeStorageDomain(validDomain), validDomain);
    }
    for (const badDomain of [
      '',
      ' ',
      ' alpha',
      'alpha ',
      'alpha beta',
      'alpha/beta',
      'alpha\\beta',
      '.',
      '..',
      'a..b',
      'a%2Fb',
      'a:b',
    ]) {
      assert.throws(() => sanitizeStorageDomain(badDomain), /INVALID_STORAGE_DOMAIN/, `domain=${JSON.stringify(badDomain)}`);
    }

    assert.equal(sanitizeRelativeStoragePath('save_slot_0.json'), 'save_slot_0.json');
    for (const badPath of [
      '',
      ' ',
      ' save_slot_0.json',
      'save_slot_0.json ',
      ' save_slot_0.json ',
      'save_slot_0.json/',
      '/save_slot_0.json',
      '\\save_slot_0.json',
      'a/b.json',
      'a//b.json',
      './save_slot_0.json',
      '../save_slot_0.json',
      '.',
      '..',
      'a..b.json',
      'save slot.json',
    ]) {
      assert.throws(() => sanitizeRelativeStoragePath(badPath), /INVALID_PATH/, `path=${JSON.stringify(badPath)}`);
    }

    assert.equal(sanitizeRelativeListDir(''), '');
    assert.equal(sanitizeRelativeListDir('.'), '');
    for (const badDir of [' ', ' . ', './', '/', '\\', '..', 'sub', 'a//b']) {
      assert.throws(() => sanitizeRelativeListDir(badDir), /INVALID_PATH/, `dir=${JSON.stringify(badDir)}`);
    }

    // WebIndexedDbFilePort rejects invalid storageDomain & databaseName without silent trimming
    assert.throws(() => new WebIndexedDbFilePort({ storageDomain: ' prod.web.main ' }), /INVALID_STORAGE_DOMAIN/);
    assert.throws(() => new WebIndexedDbFilePort({ storageDomain: 'foo/bar' }), /INVALID_STORAGE_DOMAIN/);
    assert.throws(
      () => new WebIndexedDbFilePort({ databaseName: ' idle_fishing_prod_v1 ', storageDomain: 'prod.web.main' }),
      /INVALID_DATABASE_NAME/
    );
  });

  it('ProductionRuntimeAssembly rejects invalid/whitespace storageDomain fail-closed', () => {
    const { versions } = buildValidatedDevConfigPack();
    const port = new WebIndexedDbFilePort({ storageDomain: 'prod.web.main' });
    const res = assembleProductionApplication({
      versions,
      files: port,
      lock: { run: async (_d, task) => task() },
      clock: { wallNowMs: () => 1_700_000_000_000, monotonicNowMs: () => 100 },
      identity: new RuntimeIdentityProvider(),
      storageDomain: ' prod.web.main ',
    });
    assert.equal(res.bindingMode, 'PRODUCTION_UNBOUND');
    assert.ok(res.blockedReasons.includes('STORAGE_DOMAIN_INVALID'));
    res.controller.destroy();
    res.router.destroy();
  });

  it('Simulated WeChatFsFilePort maps ONLY trusted ENOENT/no-such-file to null and preserves broad not-found, permission, IO, and type errors', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-wx-'));
    const g = globalThis as { wx?: unknown };
    const prevWx = g.wx;
    let mkdirCalls = 0;
    let writeCalls = 0;
    let customReadImpl: ((p: string) => unknown) | null = null;
    let customUnlinkImpl: ((p: string) => void) | null = null;
    let customReaddirImpl: ((p: string) => string[]) | null = null;

    g.wx = {
      env: { USER_DATA_PATH: tmpRoot },
      getFileSystemManager: () => ({
        accessSync: (p: string) => {
          if (p === tmpRoot) return;
          const e = new Error('accessSync:fail no such file or directory');
          throw e;
        },
        mkdirSync: () => {
          mkdirCalls += 1;
        },
        readFileSync: (p: string) => {
          if (customReadImpl) return customReadImpl(p);
          throw new Error('readFileSync:fail no such file or directory');
        },
        writeFileSync: () => {
          writeCalls += 1;
        },
        unlinkSync: (p: string) => {
          if (customUnlinkImpl) return customUnlinkImpl(p);
          throw new Error('unlinkSync:fail no such file or directory');
        },
        readdirSync: (p: string) => {
          if (customReaddirImpl) return customReaddirImpl(p);
          throw new Error('readdirSync:fail no such file or directory');
        },
      }),
    };

    try {
      const port = new WeChatFsFilePort({ namespaceDir: 'idle_fishing_prod_v1' });
      assert.equal(mkdirCalls, 0);
      assert.equal(writeCalls, 0);

      // Trusted missing errors -> null / [] / void
      assert.equal(await port.read('save_slot_0.json'), null);
      assert.deepEqual(await port.list(''), []);
      await port.remove('save_slot_0.json');

      const enoentObj = Object.assign(new Error('missing'), { code: 'ENOENT' });
      customReadImpl = () => {
        throw enoentObj;
      };
      assert.equal(await port.read('save_slot_0.json'), null);

      // Broad "not found" / "not exist" errors MUST NOT be swallowed as null!
      for (const dangerousMsg of [
        'readFileSync:fail filesystem service not found',
        'readFileSync:fail api not found',
        'readFileSync:fail device does not exist',
        'EACCES: permission denied',
        'EIO: unknown IO error',
      ]) {
        customReadImpl = () => {
          throw { errMsg: dangerousMsg };
        };
        await assert.rejects(
          () => port.read('save_slot_0.json'),
          (err: unknown) => err instanceof PlatformFileIoError && err.code === 'READ_IO_ERROR',
          `Must NOT swallow error: ${dangerousMsg}`
        );
      }

      // Non-string return types throw READ_TYPE_ERROR
      for (const badPayload of [null, undefined, 123, new ArrayBuffer(4)]) {
        customReadImpl = () => badPayload;
        await assert.rejects(
          () => port.read('save_slot_0.json'),
          (err: unknown) => err instanceof PlatformFileIoError && err.code === 'READ_TYPE_ERROR'
        );
      }

      // Remove & list preserve non-ENOENT "not found" / permission errors
      customUnlinkImpl = () => {
        throw { errMsg: 'unlinkSync:fail storage service not found' };
      };
      await assert.rejects(
        () => port.remove('save_slot_0.json'),
        (err: unknown) => err instanceof PlatformFileIoError && err.code === 'REMOVE_IO_ERROR'
      );

      customReaddirImpl = () => {
        throw { errMsg: 'readdirSync:fail EACCES permission denied' };
      };
      await assert.rejects(
        () => port.list(''),
        (err: unknown) => err instanceof PlatformFileIoError && err.code === 'LIST_IO_ERROR'
      );

      // Missing lock in production assembly keeps WeChat fail-closed with 0 writes
      const { versions } = buildValidatedDevConfigPack();
      const wxAsm = assembleProductionApplication({
        versions,
        files: port,
        lock: null,
        clock: { wallNowMs: () => 1_700_000_000_000, monotonicNowMs: () => 100 },
        identity: new RuntimeIdentityProvider(),
        storageDomain: 'prod.wechat.main',
      });
      assert.equal(wxAsm.bindingMode, 'PRODUCTION_UNBOUND');
      assert.ok(wxAsm.blockedReasons.some((r) => r.includes('SAVE_DOMAIN_LOCK_UNAVAILABLE')));
      assert.equal(mkdirCalls, 0);
      assert.equal(writeCalls, 0);
      wxAsm.controller.destroy();
      wxAsm.router.destroy();
    } finally {
      g.wx = prevWx;
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
