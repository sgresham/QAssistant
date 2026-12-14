import { accessTokenForUserId } from './google.js';

const cache = new Map();
const CACHE_MS = 5 * 60 * 1000;

const LINK_PATTERN = /href="(https:\/\/(?:www\.)?linkedin\.com\/[^"]+)"/gi;
const EXCLUDED = [
  /\/help\//i,
  /\/legal\//i,
  /\/privacy/i,
  /unsubscribe/i,
  /\/settings/i,
  /\/mypreferences/i,
  /\/psettings/i,
  /\/e\//i,
  /\/emails?[\/?]/i
];
const PREFERRED = [
  /\/feed\/update\//i,
  /\/messaging\//i,
  /\/mynetwork\//i,
  /\/jobs\/view\//i,
  /\/pulse\//i,
  /\/newsletters?\//i
];

function decodeBody(data) {
  try {
    return Buffer.from(data || '', 'base64url').toString('utf8');
  } catch {
    return '';
  }
}

function htmlBodies(payload, collected = []) {
  if (!payload) return collected;
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    collected.push(decodeBody(payload.body.data));
  }
  for (const part of payload.parts || []) {
    htmlBodies(part, collected);
  }
  return collected;
}

function isBareHub(url) {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '');
    return /^(?:\/comm)?\/(messaging|mynetwork|feed|jobs|notifications|search|inbox)$/i.test(path);
  } catch {
    return false;
  }
}

function subjectPreference(subject = '') {
  if (/job|hiring/i.test(subject)) return /\/jobs\/view\//i;
  if (/messag/i.test(subject)) return /\/messaging\/thread\//i;
  if (/invitation|connection|connect/i.test(subject)) return /\/mynetwork\//i;
  if (/post|shared|commented|mention|reaction/i.test(subject)) return /\/feed\/update\//i;
  if (/newsletter|article/i.test(subject)) return /\/pulse\//i;
  return null;
}

export function extractLinkedInLink(payload, subject = '') {
  const html = htmlBodies(payload).join('\n');
  const links = [];
  let match;
  LINK_PATTERN.lastIndex = 0;
  while ((match = LINK_PATTERN.exec(html)) !== null) {
    const url = match[1].replace(/&amp;/g, '&');
    if (EXCLUDED.some((pattern) => pattern.test(url))) continue;
    if (isBareHub(url)) continue;
    links.push(url);
  }

  const specific = subjectPreference(subject);
  if (specific) {
    const hit = links.find((url) => specific.test(url));
    if (hit) return hit;
  }

  const preferred = links.find((url) => PREFERRED.some((pattern) => pattern.test(url)));
  return preferred || links[0] || null;
}

export async function fetchLinkedInItems(userId) {
  const { accessToken } = await accessTokenForUserId(userId);

  const query = encodeURIComponent('from:linkedin.com newer_than:30d');
  const listResponse = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&q=${query}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listResponse.ok) {
    throw new Error('Gmail request failed');
  }
  const list = await listResponse.json();

  return Promise.all((list.messages || []).slice(0, 5).map(async ({ id }) => {
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!response.ok) {
      return { id, title: 'LinkedIn update', summary: '', date: '', link: null };
    }
    const detail = await response.json();
    const headers = {};
    for (const header of detail.payload?.headers || []) {
      headers[header.name.toLowerCase()] = header.value;
    }
    return {
      id,
      title: headers.subject || 'LinkedIn update',
      summary: detail.snippet || '',
      date: headers.date || '',
      link: extractLinkedInLink(detail.payload, headers.subject || '')
    };
  }));
}

export async function getLinkedInItems(req, res) {
  try {
    const cacheKey = String(req.user.id);
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_MS) {
      return res.json(cached.items);
    }

    const items = await fetchLinkedInItems(req.user.id);
    cache.set(cacheKey, { at: Date.now(), items });
    res.json(items);
  } catch (error) {
    if (error.message === 'Google account not connected') {
      return res.status(409).json({ error: error.message });
    }
    if (error.message === 'Gmail request failed') {
      return res.status(502).json({ error: error.message });
    }
    console.error('LinkedIn fetch failed:', error);
    res.status(500).json({ error: error.message });
  }
}
