import { User } from './auth.js';

export async function getEmailRules(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user.emailRules || []);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function saveEmailRule(req, res) {
  try {
    const match = String(req.body.match || '').trim().toLowerCase();
    const action = req.body.action;
    if (!match || !['important', 'ignore'].includes(action)) {
      return res.status(400).json({ error: 'A sender match and an important or ignore action are required' });
    }
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const existing = (user.emailRules || []).filter((rule) => rule.match !== match);
    user.emailRules = [...existing, { match, action }];
    await user.save();
    res.json(user.emailRules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
