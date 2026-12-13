import mongoose from 'mongoose';
import { User } from './auth.js';
import { Folder, Conversation, AiProvider, TtsProvider, McpServer } from './db.js';

// Middleware: the authenticated user must hold the administrator flag.
export async function requireAdmin(req, res, next) {
  try {
    const user = req.dbUser || await User.findById(req.user?.id);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    if (!user.isAdmin) {
      return res.status(403).json({ error: 'Administrator access required' });
    }
    req.adminUser = user;
    next();
  } catch (error) {
    console.error('Error checking administrator access:', error);
    res.status(500).json({ error: error.message });
  }
}

// List every registered account without password or OAuth material.
export async function listUsers(req, res) {
  try {
    const users = await User.find({}, { email: 1, isAdmin: 1, createdAt: 1, lastLoginAt: 1 })
      .sort({ createdAt: 1 })
      .lean();
    res.json(users.map((user) => ({
      id: user._id,
      email: user.email,
      isAdmin: !!user.isAdmin,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null
    })));
  } catch (error) {
    console.error('Error listing users:', error);
    res.status(500).json({ error: error.message });
  }
}

// Delete an account and every record it owns.
export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (String(req.user.id) === String(id)) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const [folders, conversations, aiProviders, ttsProviders, mcpServers] = await Promise.all([
      Folder.deleteMany({ userId: user._id }),
      Conversation.deleteMany({ userId: user._id }),
      AiProvider.deleteMany({ userId: user._id }),
      TtsProvider.deleteMany({ userId: user._id }),
      McpServer.deleteMany({ userId: user._id })
    ]);

    await user.deleteOne();

    res.json({
      message: 'User deleted',
      deleted: {
        folders: folders.deletedCount,
        conversations: conversations.deletedCount,
        aiProviders: aiProviders.deletedCount,
        ttsProviders: ttsProviders.deletedCount,
        mcpServers: mcpServers.deletedCount
      }
    });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: error.message });
  }
}
