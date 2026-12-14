const FEED_TIMEOUT_MS = 8000;
const CACHE_MS = 10 * 60 * 1000;
const ITEM_LIMIT = 12;

export const TOPICS = [
  {
    key: 'australia',
    label: 'Australian news',
    feeds: [
      { url: 'https://www.abc.net.au/news/feed/51120/rss.xml', source: 'ABC News' },
      { url: 'https://www.sbs.com.au/news/feed', source: 'SBS News' }
    ]
  },
  {
    key: 'uspolitics',
    label: 'US politics',
    feeds: [
      { url: 'https://feeds.npr.org/1014/rss.xml', source: 'NPR Politics' },
      { url: 'https://rss.politico.com/politics-news.xml', source: 'Politico' }
    ]
  },
  {
    key: 'ai',
    label: 'AI',
    feeds: [
      { url: 'https://techcrunch.com/category/artificial-intelligence/feed/', source: 'TechCrunch' },
      { url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', source: 'The Verge' }
    ]
  },
  {
    key: 'cyber',
    label: 'Cyber',
    feeds: [
      { url: 'https://krebsonsecurity.com/feed/', source: 'Krebs on Security' },
      { url: 'https://www.bleepingcomputer.com/feed/', source: 'BleepingComputer' },
      { url: 'https://therecord.media/feed', source: 'The Record' }
    ]
  },
  {
    key: 'uplifting',
    label: 'Uplifting',
    feeds: [
      { url: 'https://www.goodnewsnetwork.org/feed/', source: 'Good News Network' },
      { url: 'https://www.optimistdaily.com/feed/', source: 'The Optimist Daily' }
    ]
  }
];

let cache = null;

export function clearNewsCache() {
  cache = null;
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…'
};

export function decodeEntities(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function cleanText(value) {
  return decodeEntities(value)
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1] : '';
}

function pickLink(block) {
  const atom = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (atom) return cleanText(atom[1]);
  return cleanText(pickTag(block, 'link'));
}

function pickDate(block) {
  const raw = pickTag(block, 'pubDate') || pickTag(block, 'published') || pickTag(block, 'updated') || pickTag(block, 'dc:date');
  const text = cleanText(raw);
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export function parseFeed(xml, source) {
  const items = [];
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  for (const block of blocks) {
    const title = cleanText(pickTag(block, 'title'));
    const link = pickLink(block);
    if (!title || !link) continue;
    if (/^podcast transcript/i.test(title)) continue;
    items.push({
      title,
      link,
      source,
      publishedAt: pickDate(block)
    });
  }
  return items;
}

async function fetchFeed(feed) {
  const response = await fetch(feed.url, {
    headers: {
      'User-Agent': 'QAssistant/1.0 (+https://qassistant.alacritycore.com)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml'
    },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`Feed ${feed.url} returned ${response.status}`);
  }
  return parseFeed(await response.text(), feed.source);
}

function dedupe(items) {
  const seen = new Set();
  const unique = [];
  for (const item of items) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

async function topicStories(topic) {
  const results = await Promise.allSettled(topic.feeds.map(fetchFeed));
  const items = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    } else {
      console.warn('News feed failed:', result.reason?.message || result.reason);
    }
  }
  return dedupe(items)
    .map((item) => ({ ...item, topic: topic.key, topicLabel: topic.label }))
    .sort((a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0))
    .slice(0, ITEM_LIMIT);
}

export async function fetchNews(req, res) {
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return res.json(cache.data);
  }
  const topics = await Promise.all(
    TOPICS.map(async (topic) => ({
      key: topic.key,
      label: topic.label,
      items: await topicStories(topic)
    }))
  );
  const data = { topics, fetchedAt: new Date().toISOString() };
  cache = { at: Date.now(), data };
  return res.json(data);
}
