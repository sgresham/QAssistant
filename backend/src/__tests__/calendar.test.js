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
    email: 'calendaruser@test.com',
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
  const mod = await import('../calendar.js');
  return mod[name];
}

describe('Calendar CRUD', () => {
  beforeEach(async () => {
    await createUser();
  });

  it('creates an event with a title and date', async () => {
    const createCalendarEvent = await importHandler('createCalendarEvent');
    const req = {
      body: { title: 'Dentist', date: '2026-12-20', type: 'event' },
      user: { id: testUser._id.toString() }
    };
    const res = mockRes();
    await createCalendarEvent(req, res);
    expect(res.statusCode).toBe(201);
    expect(res.body.title).toBe('Dentist');
    expect(res.body.type).toBe('event');
    expect(res.body.recurring).toBe(false);
  });

  it('stores the start time and duration', async () => {
    const createCalendarEvent = await importHandler('createCalendarEvent');
    const req = {
      body: {
        title: 'Dentist',
        date: '2026-12-20',
        type: 'event',
        startTime: '09:30',
        durationMinutes: 90
      },
      user: { id: testUser._id.toString() }
    };
    const res = mockRes();
    await createCalendarEvent(req, res);
    expect(res.statusCode).toBe(201);
    expect(res.body.startTime).toBe('09:30');
    expect(res.body.durationMinutes).toBe(90);
  });

  it('persists', async () => {
    const createCalendarEvent = await importHandler('createCalendarEvent');
    const getCalendarEvents = await importHandler('getCalendarEvents');
    await createCalendarEvent(
      { body: { title: 'School holidays', date: '2026-12-18', type: 'school_holiday', endDate: '2027-01-05' }, user: { id: testUser._id.toString() } },
      mockRes()
    );
    const res = mockRes();
    await getCalendarEvents({ user: { id: testUser._id.toString() } }, res);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('School holidays');
    expect(res.body[0].type).toBe('school_holiday');
  });

  it('makes birthdays recurring', async () => {
    const createCalendarEvent = await importHandler('createCalendarEvent');
    const req = {
      body: { title: 'Abbey birthday', date: '1990-04-12', type: 'birthday' },
      user: { id: testUser._id.toString() }
    };
    const res = mockRes();
    await createCalendarEvent(req, res);
    expect(res.body.recurring).toBe(true);
  });

  it('does not return another user\'s events', async () => {
    const other = await getUserModel().create({
      email: 'othercalendar@test.com',
      password: await bcrypt.hash('pass123', 10),
    });
    const createCalendarEvent = await importHandler('createCalendarEvent');
    await createCalendarEvent(
      { body: { title: 'Private event', date: '2026-12-20', type: 'event' }, user: { id: other._id.toString() } },
      mockRes()
    );
    const getCalendarEvents = await importHandler('getCalendarEvents');
    const res = mockRes();
    await getCalendarEvents({ user: { id: testUser._id.toString() } }, res);
    expect(res.body).toEqual([]);
  });

  it('deletes an event', async () => {
    const createCalendarEvent = await importHandler('createCalendarEvent');
    const deleteCalendarEvent = await importHandler('deleteCalendarEvent');
    const created = mockRes();
    await createCalendarEvent(
      { body: { title: 'Old event', date: '2026-12-20', type: 'event' }, user: { id: testUser._id.toString() } },
      created
    );
    const res = mockRes();
    await deleteCalendarEvent(
      { params: { id: created.body._id.toString() }, user: { id: testUser._id.toString() } },
      res
    );
    expect(res.statusCode).toBe(200);
    const getCalendarEvents = await importHandler('getCalendarEvents');
    const listRes = mockRes();
    await getCalendarEvents({ user: { id: testUser._id.toString() } }, listRes);
    expect(listRes.body).toEqual([]);
  });
});
