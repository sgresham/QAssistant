import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const saPath = path.join(os.tmpdir(), 'qassistant-keep-sa-test.json');
let user;

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status: function (code) {
      this.statusCode = code;
      return this;
    },
    json: function (data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

async function keepModule() {
  return import('../keep.js');
}

describe('Google Keep', () => {
  beforeEach(() => {
    user = { id: 'u1', email: 'steve@gresham.id.au' };
    fs.writeFileSync(saPath, JSON.stringify({
      client_email: 'keep-sa@test.iam.gserviceaccount.com',
      private_key: 'test-private-key'
    }));
    process.env.GOOGLE_KEEP_SA_PATH = saPath;
  });

  afterEach(() => {
    delete process.env.GOOGLE_KEEP_SA_PATH;
    try { fs.unlinkSync(saPath); } catch {}
    vi.unstubAllGlobals();
  });

  it('returns non-trashed notes', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        notes: [
          { name: 'notes/1', title: 'Shopping list', updateTime: '2026-12-14T08:00:00Z' },
          { name: 'notes/2', title: 'Old note', trashed: true }
        ]
      })
    })));

    const { getKeepNotes } = await keepModule();
    const res = mockRes();
    await getKeepNotes({ user }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: 'notes/1',
      title: 'Shopping list',
      updated: '2026-12-14T08:00:00Z'
    });
  });

  it('refuses when not configured', async () => {
    process.env.GOOGLE_KEEP_SA_PATH = path.join(os.tmpdir(), 'missing-keep-sa.json');
    const { getKeepNotes } = await keepModule();
    const res = mockRes();
    await getKeepNotes({ user }, res);
    expect(res.statusCode).toBe(409);
  });
});
