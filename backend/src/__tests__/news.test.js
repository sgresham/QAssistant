import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fetchNews, clearNewsCache } from '../news.js';

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
}

function rssFeed(title, link, date) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Feed</title>
<item>
  <title><![CDATA[${title}]]></title>
  <link>${link}</link>
  <pubDate>${date || 'Mon, 14 Dec 2026 08:00:00 +1100'}</pubDate>
</item>
</channel></rss>`;
}

function atomFeed(title, link, date) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Feed</title>
<entry>
  <title type="html">${title}</title>
  <link rel="alternate" href="${link}" />
  <updated>${date || '2026-12-14T08:00:00Z'}</updated>
</entry>
</feed>`;
}

function hostOf(url) {
  return new URL(url).hostname;
}

function feedFor(url) {
  const host = hostOf(url);
  if (host.includes('theverge.com')) {
    return atomFeed(`Atom story from ${host}`, `https://example.com/${host}/story`);
  }
  return rssFeed(`Story from ${host}`, `https://example.com/${host}/story`);
}

describe('News feed', () => {
  beforeEach(() => {
    clearNewsCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearNewsCache();
  });

  it('returns stories for the five requested topics', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({ ok: true, text: async () => feedFor(url) })));

    const res = mockRes();
    await fetchNews({}, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.topics.map((topic) => topic.key)).toEqual([
      'australia',
      'uspolitics',
      'ai',
      'cyber',
      'uplifting'
    ]);
    for (const topic of res.body.topics) {
      expect(topic.items.length).toBeGreaterThan(0);
      expect(topic.label).toBeTruthy();
    }
  });

  it('gives every story its topic, source, published time and link', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({ ok: true, text: async () => feedFor(url) })));

    const res = mockRes();
    await fetchNews({}, res);

    const items = res.body.topics.flatMap((topic) => topic.items);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.topic).toBeTruthy();
      expect(item.source).toBeTruthy();
      expect(item.publishedAt).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.link).toMatch(/^https?:\/\//);
    }
    const verge = items.find((item) => item.source === 'The Verge');
    expect(verge).toBeDefined();
    expect(verge.link).toContain('theverge.com');
  });

  it('leaves the other topics populated when a feed fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url.includes('abc.net.au') || url.includes('techcrunch.com')) {
        throw new Error('feed unavailable');
      }
      return { ok: true, text: async () => feedFor(url) };
    }));

    const res = mockRes();
    await fetchNews({}, res);

    expect(res.statusCode).toBe(200);
    const byKey = Object.fromEntries(res.body.topics.map((topic) => [topic.key, topic]));
    expect(byKey.australia.items.length).toBeGreaterThan(0);
    expect(byKey.ai.items.length).toBeGreaterThan(0);
    expect(byKey.uspolitics.items.length).toBeGreaterThan(0);
    expect(byKey.cyber.items.length).toBeGreaterThan(0);
    expect(byKey.uplifting.items.length).toBeGreaterThan(0);
  });
});
