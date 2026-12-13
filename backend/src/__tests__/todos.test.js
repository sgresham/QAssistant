import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

function getUserModel() {
  return mongoose.model('User');
}

let testUser;

async function createUser() {
  const User = getUserModel();
  testUser = await User.create({
    email: 'todouser@test.com',
    password: await bcrypt.hash('pass123', 10),
  });
  return testUser;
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

async function importHandler(name) {
  const mod = await import('../todos.js');
  return mod[name];
}

describe('Todo CRUD', () => {
  beforeEach(async () => {
    await createUser();
  });

  it('creates a todo with the supplied text', async () => {
    const createTodo = await importHandler('createTodo');
    const req = { body: { text: 'Call the bank' }, user: { id: testUser._id.toString() } };
    const res = mockRes();
    await createTodo(req, res);
    expect(res.statusCode).toBe(201);
    expect(res.body.text).toBe('Call the bank');
    expect(res.body.completed).toBe(false);
  });

  it('persists', async () => {
    const createTodo = await importHandler('createTodo');
    const getTodos = await importHandler('getTodos');
    await createTodo(
      { body: { text: 'Renew registration' }, user: { id: testUser._id.toString() } },
      mockRes()
    );
    const listRes = mockRes();
    await getTodos({ user: { id: testUser._id.toString() } }, listRes);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].text).toBe('Renew registration');
  });

  it('does not return another user\'s todos', async () => {
    const other = await getUserModel().create({
      email: 'othertodo@test.com',
      password: await bcrypt.hash('pass123', 10),
    });
    const createTodo = await importHandler('createTodo');
    await createTodo(
      { body: { text: 'Private task' }, user: { id: other._id.toString() } },
      mockRes()
    );
    const getTodos = await importHandler('getTodos');
    const res = mockRes();
    await getTodos({ user: { id: testUser._id.toString() } }, res);
    expect(res.body).toEqual([]);
  });

  it('marks a todo complete', async () => {
    const createTodo = await importHandler('createTodo');
    const updateTodo = await importHandler('updateTodo');
    const created = mockRes();
    await createTodo(
      { body: { text: 'Send invoice' }, user: { id: testUser._id.toString() } },
      created
    );
    const res = mockRes();
    await updateTodo(
      { params: { id: created.body._id.toString() }, body: { completed: true }, user: { id: testUser._id.toString() } },
      res
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.completed).toBe(true);
  });

  it('deletes a todo', async () => {
    const createTodo = await importHandler('createTodo');
    const deleteTodo = await importHandler('deleteTodo');
    const created = mockRes();
    await createTodo(
      { body: { text: 'Old task' }, user: { id: testUser._id.toString() } },
      created
    );
    const res = mockRes();
    await deleteTodo(
      { params: { id: created.body._id.toString() }, user: { id: testUser._id.toString() } },
      res
    );
    expect(res.statusCode).toBe(200);
    const getTodos = await importHandler('getTodos');
    const listRes = mockRes();
    await getTodos({ user: { id: testUser._id.toString() } }, listRes);
    expect(listRes.body).toEqual([]);
  });
});
