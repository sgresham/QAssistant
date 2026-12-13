import { describe, it, expect, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Folder, Conversation, AiProvider, TtsProvider, McpServer } from '../db.js';

function getUserModel() {
  return mongoose.model('User');
}

const JWT_SECRET = 'test_jwt_secret';

beforeEach(() => {
  process.env.JWT_SECRET = JWT_SECRET;
});

async function createUser(email, isAdmin = false) {
  const User = getUserModel();
  return User.create({
    email,
    password: await bcrypt.hash('pass123', 10),
    isAdmin,
  });
}

function tokenFor(user) {
  return jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: '24h' });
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

describe('User administration', () => {
  describe('admin gate', () => {
    it('lets an administrator through', async () => {
      const admin = await createUser('gate-admin@test.com', true);
      const { requireAdmin } = await import('../users.js');
      const req = { user: { id: admin._id.toString() } };
      const res = mockRes();
      let called = false;
      await requireAdmin(req, res, () => { called = true; });
      expect(called).toBe(true);
      expect(res.statusCode).toBe(200);
    });

    it('refuses a non-admin with 403', async () => {
      const user = await createUser('gate-user@test.com', false);
      const { requireAdmin } = await import('../users.js');
      const req = { user: { id: user._id.toString() } };
      const res = mockRes();
      let called = false;
      await requireAdmin(req, res, () => { called = true; });
      expect(called).toBe(false);
      expect(res.statusCode).toBe(403);
    });
  });

  describe('list users', () => {
    it('lists users', async () => {
      const admin = await createUser('list-admin@test.com', true);
      await createUser('member-one@test.com', false);
      await createUser('member-two@test.com', false);
      const { listUsers } = await import('../users.js');
      const req = { user: { id: admin._id.toString() } };
      const res = mockRes();
      await listUsers(req, res);
      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(3);
      const emails = res.body.map((u) => u.email).sort();
      expect(emails).toEqual(['list-admin@test.com', 'member-one@test.com', 'member-two@test.com']);
    });

    it('returns last login', async () => {
      const admin = await createUser('lastlogin-admin@test.com', true);
      const member = await createUser('lastlogin-member@test.com', false);
      member.lastLoginAt = new Date('2026-12-14T08:00:00.000Z');
      await member.save();

      const { listUsers } = await import('../users.js');
      const req = { user: { id: admin._id.toString() } };
      const res = mockRes();
      await listUsers(req, res);

      const row = res.body.find((u) => u.email === 'lastlogin-member@test.com');
      expect(row.lastLoginAt).toBe('2026-12-14T08:00:00.000Z');
    });

    it('no secrets', async () => {
      const admin = await createUser('secrets-admin@test.com', true);
      const { listUsers } = await import('../users.js');
      const req = { user: { id: admin._id.toString() } };
      const res = mockRes();
      await listUsers(req, res);
      const row = res.body[0];
      expect(row.email).toBe('secrets-admin@test.com');
      expect(row.isAdmin).toBe(true);
      expect(row.createdAt).toBeDefined();
      expect(row.password).toBeUndefined();
      expect(row.googleId).toBeUndefined();
    });
  });

  describe('revocation', () => {
    it('deleted account token is rejected', async () => {
      const user = await createUser('revoked@test.com', false);
      const token = tokenFor(user);
      await user.deleteOne();

      const { authenticateToken } = await import('../auth.js');
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockRes();
      let called = false;
      await authenticateToken(req, res, () => { called = true; });

      expect(called).toBe(false);
      expect(res.statusCode).toBe(401);
    });
  });

  describe('delete user', () => {
    it('cascade', async () => {
      const admin = await createUser('cascade-admin@test.com', true);
      const target = await createUser('cascade-target@test.com', false);
      const other = await createUser('cascade-other@test.com', false);

      await Folder.create({ name: 'Target folder', userId: target._id });
      await Conversation.create({ title: 'Target chat', userId: target._id, messages: [] });
      await AiProvider.create({ name: 'Target AI', baseUrl: 'http://ai.test/v1', userId: target._id });
      await TtsProvider.create({ name: 'Target TTS', userId: target._id });
      await McpServer.create({ name: 'Target MCP', url: 'http://mcp.test/mcp', userId: target._id });

      await Folder.create({ name: 'Other folder', userId: other._id });
      await Conversation.create({ title: 'Other chat', userId: other._id, messages: [] });
      await AiProvider.create({ name: 'Other AI', baseUrl: 'http://ai.test/v1', userId: other._id });
      await TtsProvider.create({ name: 'Other TTS', userId: other._id });
      await McpServer.create({ name: 'Other MCP', url: 'http://mcp.test/mcp', userId: other._id });

      const { deleteUser } = await import('../users.js');
      const req = { params: { id: target._id.toString() }, user: { id: admin._id.toString() } };
      const res = mockRes();
      await deleteUser(req, res);

      expect(res.statusCode).toBe(200);
      expect(await getUserModel().findById(target._id)).toBeNull();
      expect(await Folder.countDocuments({ userId: target._id })).toBe(0);
      expect(await Conversation.countDocuments({ userId: target._id })).toBe(0);
      expect(await AiProvider.countDocuments({ userId: target._id })).toBe(0);
      expect(await TtsProvider.countDocuments({ userId: target._id })).toBe(0);
      expect(await McpServer.countDocuments({ userId: target._id })).toBe(0);

      expect(await Folder.countDocuments({ userId: other._id })).toBe(1);
      expect(await Conversation.countDocuments({ userId: other._id })).toBe(1);
      expect(await AiProvider.countDocuments({ userId: other._id })).toBe(1);
      expect(await TtsProvider.countDocuments({ userId: other._id })).toBe(1);
      expect(await McpServer.countDocuments({ userId: other._id })).toBe(1);
    });

    it('self delete', async () => {
      const admin = await createUser('self-admin@test.com', true);
      const { deleteUser } = await import('../users.js');
      const req = { params: { id: admin._id.toString() }, user: { id: admin._id.toString() } };
      const res = mockRes();
      await deleteUser(req, res);
      expect(res.statusCode).toBe(400);
      expect(await getUserModel().findById(admin._id)).not.toBeNull();
    });
  });
});
