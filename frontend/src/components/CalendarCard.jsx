import React, { useEffect, useMemo, useState } from 'react';
import { FaCalendarAlt, FaTrash } from 'react-icons/fa';
import { apiGet, apiPost, apiDelete } from '../api';
import CardModal from './CardModal';

const TYPE_LABELS = {
  event: 'Event',
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  school_holiday: 'School holidays'
};

const GROUPS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' }
];

function startOfDay(value) {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function occurrenceStart(event, year) {
  const source = new Date(event.date);
  if (!event.recurring) {
    return startOfDay(source);
  }
  return new Date(year, source.getMonth(), source.getDate());
}

function occurrenceEnd(event, start) {
  if (!event.endDate) return start;
  const source = new Date(event.date);
  const end = new Date(event.endDate);
  const spanDays = Math.round((end - source) / 86400000);
  return addDays(start, spanDays);
}

function bucketFor(event, today) {
  const todayStart = startOfDay(today);
  const year = todayStart.getFullYear();
  const start = occurrenceStart(event, year);
  if (Number.isNaN(start.getTime())) return null;

  const end = occurrenceEnd(event, start);
  const weekday = (todayStart.getDay() + 6) % 7; // Monday = 0
  const weekEnd = addDays(todayStart, 6 - weekday);
  const monthEnd = new Date(year, todayStart.getMonth() + 1, 0);

  const overlaps = (from, to) => start <= to && end >= from;

  if (overlaps(todayStart, todayStart)) return 'today';
  if (overlaps(addDays(todayStart, 1), weekEnd)) return 'week';
  if (overlaps(addDays(todayStart, 1), monthEnd)) return 'month';
  return null;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

function formatClock(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  });
}

function formatDuration(minutes) {
  if (!minutes) return '';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ');
}

function timeLabelFor(event) {
  if (event.allDay) {
    return 'All day';
  }
  if (event.startTime) {
    const duration = formatDuration(event.durationMinutes);
    return duration ? `${formatClock(event.startTime)} · ${duration}` : formatClock(event.startTime);
  }
  if (event.source === 'google' && event.date) {
    const start = new Date(event.date);
    if (!Number.isNaN(start.getTime())) {
      const clock = start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      const end = event.endDate ? new Date(event.endDate) : null;
      const minutes = end && !Number.isNaN(end.getTime())
        ? Math.round((end - start) / 60000)
        : null;
      const duration = formatDuration(minutes);
      return duration ? `${clock} · ${duration}` : clock;
    }
  }
  if (event.endDate) {
    const start = new Date(event.date);
    const end = new Date(event.endDate);
    const days = Math.round((end - start) / 86400000);
    if (days > 0) return `All day · ${days} day${days === 1 ? '' : 's'}`;
  }
  return 'All day';
}

function CalendarCard({ today = new Date(), googleEvents = [] }) {
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', date: '', time: '', duration: '', type: 'event', endDate: '' });
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    try {
      const data = await apiGet('/api/calendar-events');
      setEvents(data);
    } catch (err) {
      console.error('Failed to fetch calendar events:', err);
      setError('Failed to load calendar.');
    }
  };

  const groups = useMemo(() => {
    const result = { today: [], week: [], month: [] };
    const merged = [
      ...events.map((event) => ({ ...event, source: 'local' })),
      ...googleEvents.map((event) => ({
        _id: `google-${event.id}`,
        title: event.title,
        date: event.start,
        endDate: event.end,
        type: 'event',
        recurring: false,
        allDay: !!event.allDay,
        link: event.link || null,
        source: 'google'
      }))
    ];
    for (const event of merged) {
      const bucket = bucketFor(event, today);
      if (bucket) {
        result[bucket].push({
          event,
          start: occurrenceStart(event, startOfDay(today).getFullYear())
        });
      }
    }
    for (const list of Object.values(result)) {
      list.sort((a, b) => a.start - b.start);
    }
    return result;
  }, [events, googleEvents, today]);

  const handleAdd = async (event) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title || !form.date) return;

    const payload = { title, date: form.date, type: form.type };
    if (form.time) payload.startTime = form.time;
    if (form.duration) payload.durationMinutes = Number(form.duration);
    if (form.type === 'school_holiday' && form.endDate) {
      payload.endDate = form.endDate;
    }

    try {
      const created = await apiPost('/api/calendar-events', payload);
      setEvents((prev) => [...prev, created]);
      setForm({ title: '', date: '', time: '', duration: '', type: 'event', endDate: '' });
      setError('');
    } catch (err) {
      console.error('Failed to add calendar event:', err);
      setError('Failed to add event.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiDelete(`/api/calendar-events/${id}`);
      setEvents((prev) => prev.filter((event) => event._id !== id));
    } catch (err) {
      console.error('Failed to delete calendar event:', err);
      setError('Failed to delete event.');
    }
  };

  const renderCalendarItem = ({ event, start }) => (
    <li key={event._id} className="calendar-item">
      {event.source === 'google' ? (
        <span className="calendar-type calendar-type-google">Google</span>
      ) : (
        <span className={`calendar-type calendar-type-${event.type}`}>
          {TYPE_LABELS[event.type] || 'Event'}
        </span>
      )}
      {event.link ? (
        <a
          className="calendar-title calendar-link"
          href={event.link}
          target="_blank"
          rel="noopener noreferrer"
        >
          {event.title}
        </a>
      ) : (
        <span className="calendar-title">{event.title}</span>
      )}
      <span className="calendar-meta">
        <span className="calendar-date">{formatDate(start)}</span>
        <span className="calendar-time">{timeLabelFor(event)}</span>
      </span>
      {event.source !== 'google' && (
        <button
          type="button"
          className="todo-delete"
          aria-label={`Delete ${event.title}`}
          onClick={() => handleDelete(event._id)}
        >
          <FaTrash />
        </button>
      )}
    </li>
  );

  return (
    <section className="portal-card calendar-card">
      <div className="portal-card-header">
        <h2>
          <button type="button" className="portal-title-btn" onClick={() => setModalOpen(true)}>
            <FaCalendarAlt className="portal-section-icon" /> Calendar
          </button>
        </h2>
        <span className="portal-count">{events.length} saved</span>
      </div>

      <form className="calendar-form" onSubmit={handleAdd}>
        <input
          type="text"
          value={form.title}
          onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
          placeholder="Event title"
          aria-label="Event title"
        />
        <input
          type="date"
          value={form.date}
          onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
          aria-label="Event date"
        />
        <input
          type="time"
          value={form.time}
          onChange={(event) => setForm((prev) => ({ ...prev, time: event.target.value }))}
          aria-label="Start time"
        />
        <input
          type="number"
          min="0"
          step="15"
          value={form.duration}
          onChange={(event) => setForm((prev) => ({ ...prev, duration: event.target.value }))}
          aria-label="Duration"
          placeholder="Duration (min)"
        />
        <select
          value={form.type}
          onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
          aria-label="Event type"
        >
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        {form.type === 'school_holiday' && (
          <input
            type="date"
            value={form.endDate}
            onChange={(event) => setForm((prev) => ({ ...prev, endDate: event.target.value }))}
            aria-label="End date"
          />
        )}
        <button type="submit" className="btn-primary" aria-label="Add event">Add</button>
      </form>

      {error && <div className="error-message">{error}</div>}

      <div className="calendar-groups">
        {GROUPS.map(({ key, label }) => (
          <div className="calendar-group" key={key}>
            <h3>{label}</h3>
            {groups[key].length === 0 ? (
              <p className="empty-state">Nothing scheduled.</p>
            ) : (
              <ul className="calendar-list">
                {groups[key].map(renderCalendarItem)}
              </ul>
            )}
          </div>
        ))}
      </div>

      {modalOpen && (
        <CardModal title="Calendar" onClose={() => setModalOpen(false)}>
          {GROUPS.map(({ key, label }) => (
            <div className="calendar-group" key={key}>
              <h3>{label}</h3>
              {groups[key].length === 0 ? (
                <p className="empty-state">Nothing scheduled.</p>
              ) : (
                <ul className="calendar-list">
                  {groups[key].map(renderCalendarItem)}
                </ul>
              )}
            </div>
          ))}
        </CardModal>
      )}
    </section>
  );
}

export default CalendarCard;
