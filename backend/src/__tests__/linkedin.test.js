import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

function getUserModel() {
  return mongoose.model('User');
}

function encodeHtml(html) {
  return Buffer.from(html, 'utf8').toString('base64url');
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
  };
  return res;
}

async function linkedinModule() {
  return import('../linkedin.js');
}

let testUser;

describe('LinkedIn from Gmail', () => {
  beforeEach(async () => {
    const User = getUserModel();
    testUser = await User.create({
      email: `linkedin-${Date.now()}@test.com`,
      password: await bcrypt.hash('pass123', 10),
    });
    const { storeGoogleTokens } = await import('../google.js');
    await storeGoogleTokens(testUser._id, { refresh_token: 'refresh-token-123' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('extracts a content link', async () => {
    const { extractLinkedInLink } = await linkedinModule();
    const html = [
      '<a href="https://www.linkedin.com/e/unsubscribe?x=1">Unsubscribe</a>',
      '<a href="https://www.linkedin.com/feed/update/urn:li:activity:123">See post</a>'
    ].join('');
    const payload = { mimeType: 'text/html', body: { data: encodeHtml(html) } };
    expect(extractLinkedInLink(payload)).toBe('https://www.linkedin.com/feed/update/urn:li:activity:123');
  });

  it('prefers a job link in a job alert', async () => {
    const { extractLinkedInLink } = await linkedinModule();
    const html = [
      '<a href="https://www.linkedin.com/comm/messaging/?lipi=abc">Messaging</a>',
      '<a href="https://www.linkedin.com/jobs/view/123456">Software Engineer</a>'
    ].join('');
    const payload = { mimeType: 'text/html', body: { data: encodeHtml(html) } };
    expect(extractLinkedInLink(payload, 'Jobs for you')).toBe('https://www.linkedin.com/jobs/view/123456');
  });

  it('ignores bare hub links', async () => {
    const { extractLinkedInLink } = await linkedinModule();
    const html = '<a href="https://www.linkedin.com/comm/messaging/?lipi=abc">Messaging</a>';
    const payload = { mimeType: 'text/html', body: { data: encodeHtml(html) } };
    expect(extractLinkedInLink(payload, 'You have a new message')).toBeNull();
  });

  it('returns linkedin items', async () => {
    const html = '<a href="https://www.linkedin.com/messaging/thread/abc">Read message</a>';
    vi.stubGlobal('fetch', vi.fn((url) => {
      if (url.includes('/messages?')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ messages: [{ id: 'm1' }] }) });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          snippet: 'Alex sent you a message',
          payload: {
            headers: [
              { name: 'Subject', value: 'New message from Alex' },
              { name: 'Date', value: 'Mon, 14 Dec 2026 09:00:00 +1100' }
            ],
            mimeType: 'text/html',
            body: { data: encodeHtml(html) }
          }
        })
      });
    }));

    const { getLinkedInItems } = await linkedinModule();
    const res = mockRes();
    await getLinkedInItems({ user: { id: testUser._id.toString() } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: 'm1',
      title: 'New message from Alex',
      summary: 'Alex sent you a message',
      link: 'https://www.linkedin.com/messaging/thread/abc'
    });
  });
});
