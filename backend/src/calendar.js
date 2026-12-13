import { CalendarEvent } from './db.js';

const TYPES = ['event', 'birthday', 'anniversary', 'school_holiday'];
const YEARLY_TYPES = ['birthday', 'anniversary'];

export async function getCalendarEvents(req, res) {
  try {
    const events = await CalendarEvent.find({ userId: req.user.id }).sort({ date: 1 });
    res.json(events);
  } catch (error) {
    console.error('Error listing calendar events:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function createCalendarEvent(req, res) {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const date = req.body.date ? new Date(req.body.date) : null;
    const type = TYPES.includes(req.body.type) ? req.body.type : 'event';
    const endDate = req.body.endDate ? new Date(req.body.endDate) : null;

    if (!title) {
      return res.status(400).json({ error: 'Event title is required' });
    }
    if (!date || Number.isNaN(date.getTime())) {
      return res.status(400).json({ error: 'A valid event date is required' });
    }
    if (endDate && Number.isNaN(endDate.getTime())) {
      return res.status(400).json({ error: 'The end date is invalid' });
    }

    const startTime = typeof req.body.startTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.startTime)
      ? req.body.startTime
      : null;
    const durationValue = Number(req.body.durationMinutes);
    const durationMinutes = Number.isFinite(durationValue) && durationValue > 0
      ? durationValue
      : null;

    const recurring = typeof req.body.recurring === 'boolean'
      ? req.body.recurring
      : YEARLY_TYPES.includes(type);

    const event = await CalendarEvent.create({
      title,
      date,
      endDate,
      startTime,
      durationMinutes,
      type,
      recurring,
      userId: req.user.id
    });
    res.status(201).json(event);
  } catch (error) {
    console.error('Error creating calendar event:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function deleteCalendarEvent(req, res) {
  try {
    const event = await CalendarEvent.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.json({ message: 'Event deleted' });
  } catch (error) {
    console.error('Error deleting calendar event:', error);
    res.status(500).json({ error: error.message });
  }
}
