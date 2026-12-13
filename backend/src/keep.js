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

export async function getKeepNotes(req, res) {
  const serviceAccount = keepServiceAccount();
  if (!serviceAccount || !serviceAccount.client_email || !serviceAccount.private_key) {
    return res.status(409).json({ error: 'Google Keep is not configured' });
  }

  const subject = req.user?.email || process.env.GOOGLE_KEEP_SUBJECT;
  if (!subject) {
    return res.status(400).json({ error: 'No user to impersonate' });
  }

  try {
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
      return res.status(502).json({ error: 'Keep request failed' });
    }

    const data = await response.json();
    const notes = (data.notes || [])
      .filter((note) => !note.trashed)
      .slice(0, 10)
      .map((note) => ({
        id: note.name,
        title: note.title || 'Untitled note',
        updated: note.updateTime || note.createTime || null
      }));
    res.json(notes);
  } catch (error) {
    console.error('Keep fetch failed:', error);
    res.status(500).json({ error: error.message });
  }
}
