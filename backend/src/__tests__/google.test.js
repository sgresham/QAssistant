import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

function getUserModel() {
  return mongoose.model('User');
}

let testUser;

async function createUser() {
  const User = getUserModel();
  testUser = await User.create({
    email: 'googleuser@test.com',
    password: await bcrypt.hash('pass123', 10),
  });
  return testUser;
}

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
    redirect: function (url) {
      this.redirectedTo = url;
      return this;
    },
  };
  return res;
}

async function googleModule() {
  return import('../google.js');
}

describe('Google data connection', () => {
  beforeEach(async () => {
    await createUser();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('consent URL carries offline access', async () => {
    const { buildConsentUrl } = await googleModule();
    const url = new URL(buildConsentUrl(testUser._id.toString()));
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('does not merge previously granted scopes', async () => {
    const { buildConsentUrl } = await googleModule();
    const url = new URL(buildConsentUrl(testUser._id.toString()));
    expect(url.searchParams.get('include_granted_scopes')).toBeNull();
  });

  it('encrypts the stored refresh token', async () => {
    const { storeGoogleTokens, decryptToken } = await googleModule();
    await storeGoogleTokens(testUser._id, {
      refresh_token: 'refresh-token-123',
      scope: 'https://www.googleapis.com/auth/gmail.readonly'
    });
    const user = await getUserModel().findById(testUser._id);
    expect(user.googleRefreshToken).toBeTruthy();
    expect(user.googleRefreshToken).not.toContain('refresh-token-123');
    expect(decryptToken(user.googleRefreshToken)).toBe('refresh-token-123');
  });

  it('status reports the connection state', async () => {
    const { googleStatus, storeGoogleTokens } = await googleModule();
    const before = mockRes();
    await googleStatus({ user: { id: testUser._id.toString() } }, before);
    expect(before.body.connected).toBe(false);

    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });
    const after = mockRes();
    await googleStatus({ user: { id: testUser._id.toString() } }, after);
    expect(after.body.connected).toBe(true);
    expect(after.body.connectedAt).toBeTruthy();
  });

  it('gmail returns unread messages', async () => {
    const { storeGoogleTokens, getGmailMessages } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });

    vi.stubGlobal('fetch', vi.fn((url) => {
      if (url.includes('/messages?')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ messages: [{ id: 'm1' }] }) });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          payload: {
            headers: [
              { name: 'Subject', value: 'Hello there' },
              { name: 'From', value: 'Alex <alex@test.com>' },
              { name: 'Date', value: 'Mon, 14 Dec 2026 08:00:00 +1100' }
            ]
          }
        })
      });
    }));

    const res = mockRes();
    await getGmailMessages({ user: { id: testUser._id.toString() } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body[0].subject).toBe('Hello there');
    expect(res.body[0].from).toBe('Alex <alex@test.com>');
  });

  it('returns recent emails', async () => {
    const { storeGoogleTokens, fetchClassifiedEmails } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });

    vi.stubGlobal('fetch', vi.fn((url) => {
      if (url.includes('/messages?')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ messages: [{ id: 'm1' }] }) });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          labelIds: ['IMPORTANT'],
          payload: {
            headers: [
              { name: 'Subject', value: 'Latest email' },
              { name: 'From', value: 'Alex <alex@test.com>' },
              { name: 'Date', value: 'Mon, 14 Dec 2026 08:00:00 +1100' }
            ]
          }
        })
      });
    }));

    const messages = await fetchClassifiedEmails(testUser._id, { query: 'in:inbox', limit: 1 });
    expect(messages).toHaveLength(1);
    expect(messages[0].subject).toBe('Latest email');
    expect(messages[0].group).toBe('needsYou');
  });

  it('calendar returns upcoming events', async () => {
    const { storeGoogleTokens, getCalendarEvents } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });

    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        items: [{
          id: 'g1',
          summary: 'Standup',
          start: { dateTime: '2026-12-14T09:00:00+11:00' },
          end: { dateTime: '2026-12-14T09:15:00+11:00' },
          htmlLink: 'https://calendar.google.com/calendar/event?eid=abc'
        }]
      })
    })));

    const res = mockRes();
    await getCalendarEvents({ user: { id: testUser._id.toString() } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body[0].title).toBe('Standup');
    expect(res.body[0].allDay).toBe(false);
    expect(res.body[0].link).toBe('https://calendar.google.com/calendar/event?eid=abc');
  });

  it('refuses when the account is not connected', async () => {
    const { getGmailMessages } = await googleModule();
    const res = mockRes();
    await getGmailMessages({ user: { id: testUser._id.toString() } }, res);
    expect(res.statusCode).toBe(409);
  });

  it('lists connections', async () => {
    const { listConnections, storeGoogleTokens } = await googleModule();
    const before = mockRes();
    await listConnections({ user: { id: testUser._id.toString() } }, before);
    expect(before.body[0]).toMatchObject({ id: 'google', connected: false });

    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });
    const after = mockRes();
    await listConnections({ user: { id: testUser._id.toString() } }, after);
    expect(after.body[0].connected).toBe(true);
  });

  it('revokes the token at the provider', async () => {
    const { storeGoogleTokens, disconnectGoogle } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);

    const res = mockRes();
    await disconnectGoogle({ user: { id: testUser._id.toString() } }, res);
    expect(res.statusCode).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toContain('oauth2.googleapis.com/revoke');
  });

  it('clears the connection', async () => {
    const { storeGoogleTokens, disconnectGoogle } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })));

    await disconnectGoogle({ user: { id: testUser._id.toString() } }, mockRes());
    const user = await getUserModel().findById(testUser._id);
    expect(user.googleRefreshToken).toBeUndefined();
    expect(user.googleConnectedAt).toBeUndefined();
  });

  it('does not revoke the replacement token', async () => {
    const { storeGoogleTokens, decryptToken } = await googleModule();
    await storeGoogleTokens(testUser._id, { refresh_token: 'old-token' });
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);

    await storeGoogleTokens(testUser._id, { refresh_token: 'new-token' });

    expect(fetchMock).not.toHaveBeenCalled();
    const user = await getUserModel().findById(testUser._id);
    expect(decryptToken(user.googleRefreshToken)).toBe('new-token');
  });

  it('requests only read-only scopes', async () => {
    const { SCOPES } = await googleModule();
    expect(SCOPES).toHaveLength(2);
    for (const scope of SCOPES) {
      expect(scope).toMatch(/readonly$/);
    }
  });
});
