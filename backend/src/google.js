import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User } from './auth.js';
import { classifyEmail, GROUP_ORDER } from './emailPriority.js';

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly'
];

const APP_BASE_URL = process.env.APP_BASE_URL || 'https://qassistant.alacritycore.com';
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || `${APP_BASE_URL}/api/google/callback`;

function secret() {
  return process.env.JWT_SECRET || 'default_secret_key_change_in_production';
}

function tokenKey() {
  const keyMaterial = process.env.GOOGLE_TOKEN_KEY || secret();
  return crypto.createHash('sha256').update(`qassistant-google:${keyMaterial}`).digest();
}

export function encryptToken(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', tokenKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString('base64url')).join('.');
}

export function decryptToken(value) {
  const [ivPart, tagPart, dataPart] = String(value).split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64url')),
    decipher.final()
  ]).toString('utf8');
}

export function buildConsentUrl(userId) {
  const state = jwt.sign(
    { id: String(userId), purpose: 'google-connect' },
    secret(),
    { expiresIn: '10m' }
  );
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || '',
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES.join(' '),
    state
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function storeGoogleTokens(userId, tokens) {
  const update = { googleScopes: tokens.scope || SCOPES.join(' ') };
  if (tokens.refresh_token) {
    update.googleRefreshToken = encryptToken(tokens.refresh_token);
    update.googleConnectedAt = new Date();
  }
  await User.findByIdAndUpdate(userId, update);
}

async function accessTokenFor(user) {
  if (!user.googleRefreshToken) return null;
  const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
  client.setCredentials({ refresh_token: decryptToken(user.googleRefreshToken) });
  const { token } = await client.getAccessToken();
  return token || null;
}

export async function googleConnect(req, res) {
  res.json({ url: buildConsentUrl(req.user.id) });
}

export async function listConnections(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json([{
      id: 'google',
      name: 'Google',
      connected: !!user.googleRefreshToken,
      connectedAt: user.googleConnectedAt || null,
      scopes: user.googleScopes || null
    }]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function disconnectGoogle(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (user.googleRefreshToken) {
      try {
        const token = decryptToken(user.googleRefreshToken);
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
          method: 'POST'
        });
      } catch (error) {
        console.error('Could not revoke the Google token:', error.message);
      }
    }
    user.googleRefreshToken = undefined;
    user.googleScopes = undefined;
    user.googleConnectedAt = undefined;
    await user.save();
    res.json({ message: 'Google disconnected' });
  } catch (error) {
    console.error('Google disconnect failed:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function googleCallback(req, res) {
  try {
    const { code, state } = req.query;
    if (!code || !state) {
      return res.redirect(`${APP_BASE_URL}/?google=error`);
    }
    let payload;
    try {
      payload = jwt.verify(state, secret());
    } catch (error) {
      return res.redirect(`${APP_BASE_URL}/?google=error`);
    }
    if (payload.purpose !== 'google-connect' || !payload.id) {
      return res.redirect(`${APP_BASE_URL}/?google=error`);
    }

    const client = new OAuth2Client(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      REDIRECT_URI
    );
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      return res.redirect(`${APP_BASE_URL}/?google=error`);
    }
    await storeGoogleTokens(payload.id, tokens);
    res.redirect(`${APP_BASE_URL}/?google=connected`);
  } catch (error) {
    console.error('Google callback failed:', error);
    res.redirect(`${APP_BASE_URL}/?google=error`);
  }
}

export async function googleStatus(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({
      connected: !!user.googleRefreshToken,
      connectedAt: user.googleConnectedAt || null,
      scopes: user.googleScopes || null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function accessTokenForUserId(userId) {
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');
  const accessToken = await accessTokenFor(user);
  if (!accessToken) throw new Error('Google account not connected');
  return { user, accessToken };
}

export async function fetchClassifiedEmails(userId, { query = 'is:unread in:inbox', limit = 20 } = {}) {
  const { user, accessToken } = await accessTokenForUserId(userId);
  const rules = user.emailRules || [];

  const listResponse = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${limit}&q=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listResponse.ok) {
    throw new Error('Gmail request failed');
  }
  const list = await listResponse.json();

  const messages = await Promise.all((list.messages || []).slice(0, limit).map(async ({ id }) => {
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&` +
      'metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date&' +
      'metadataHeaders=List-Unsubscribe&metadataHeaders=Precedence',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!response.ok) {
      return { id, subject: '(unavailable)', from: '', date: '', group: 'updates', score: 0 };
    }
    const detail = await response.json();
    const headers = {};
    for (const header of detail.payload?.headers || []) {
      headers[header.name.toLowerCase()] = header.value;
    }
    const { group, score } = classifyEmail(
      { labelIds: detail.labelIds || [], headers },
      rules,
      { userEmail: user.email }
    );
    return {
      id,
      subject: headers.subject || '(no subject)',
      from: headers.from || '',
      date: headers.date || '',
      group,
      score
    };
  }));

  messages.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  return messages;
}

const gmailCache = new Map();
const GMAIL_CACHE_MS = 5 * 60 * 1000;

export async function getGmailMessages(req, res) {
  try {
    const cacheKey = String(req.user.id);
    const cached = gmailCache.get(cacheKey);
    if (cached && Date.now() - cached.at < GMAIL_CACHE_MS) {
      return res.json(cached.messages);
    }

    const messages = await fetchClassifiedEmails(req.user.id);
    gmailCache.set(cacheKey, { at: Date.now(), messages });
    res.json(messages);
  } catch (error) {
    if (error.message === 'Google account not connected') {
      return res.status(409).json({ error: error.message });
    }
    if (error.message === 'Gmail request failed') {
      return res.status(502).json({ error: error.message });
    }
    console.error('Gmail fetch failed:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function fetchUpcomingCalendarEvents(userId, days = 30) {
  const { accessToken } = await accessTokenForUserId(userId);

  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + days * 86400000).toISOString();
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50'
  });
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!response.ok) {
    throw new Error('Calendar request failed');
  }
  const data = await response.json();
  return (data.items || []).map((item) => ({
    id: item.id,
    title: item.summary || '(no title)',
    start: item.start?.dateTime || item.start?.date,
    end: item.end?.dateTime || item.end?.date,
    allDay: !!item.start?.date,
    link: item.htmlLink || null
  }));
}

export async function getCalendarEvents(req, res) {
  try {
    res.json(await fetchUpcomingCalendarEvents(req.user.id));
  } catch (error) {
    if (error.message === 'Google account not connected') {
      return res.status(409).json({ error: error.message });
    }
    if (error.message === 'Calendar request failed') {
      return res.status(502).json({ error: error.message });
    }
    console.error('Calendar fetch failed:', error);
    res.status(500).json({ error: error.message });
  }
}
