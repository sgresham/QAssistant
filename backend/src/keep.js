import fs from 'fs';
import { JWT } from 'google-auth-library';

export const KEEP_SCOPES = ['https://www.googleapis.com/auth/keep.readonly'];

const DEFAULT_SA_PATH = '/run/credentials/google/google-keep-sa.json';

export function keepServiceAccount() {
  const saPath = process.env.GOOGLE_KEEP_SA_PATH || DEFAULT_SA_PATH;
  try {
    if (!fs.existsSync(saPath)) return null;
    return JSON.parse(fs.readFileSync(saPath, 'utf8'));
  } catch (error) {
    console.error('Could not read the Keep service account:', error.message);
    return null;
  }
}

export async function fetchKeepNotes(subject) {
  const serviceAccount = keepServiceAccount();
  if (!serviceAccount || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('Google Keep is not configured');
  }
  if (!subject) {
    throw new Error('No user to impersonate');
  }

  const client = new JWT({
    email: serviceAccount.client_email,
    key: serviceAccount.private_key,
    scopes: KEEP_SCOPES,
    subject
  });
  const { access_token } = await client.authorize();

  const response = await fetch('https://keep.googleapis.com/v1/notes?pageSize=10', {
    headers: { Authorization: `Bearer ${access_token}` }
  });
  if (!response.ok) {
    throw new Error('Keep request failed');
  }

  const data = await response.json();
  return (data.notes || [])
    .filter((note) => !note.trashed)
    .slice(0, 10)
    .map((note) => ({
      id: note.name,
      title: note.title || 'Untitled note',
      updated: note.updateTime || note.createTime || null
    }));
}

export async function getKeepNotes(req, res) {
  try {
    res.json(await fetchKeepNotes(req.user?.email || process.env.GOOGLE_KEEP_SUBJECT));
  } catch (error) {
    if (error.message === 'Google Keep is not configured') {
      return res.status(409).json({ error: error.message });
    }
    if (error.message === 'No user to impersonate') {
      return res.status(400).json({ error: error.message });
    }
    if (error.message === 'Keep request failed') {
      return res.status(502).json({ error: error.message });
    }
    console.error('Keep fetch failed:', error);
    res.status(500).json({ error: error.message });
  }
}
