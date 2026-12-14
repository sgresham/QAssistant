import React, { useState, useEffect, useMemo } from 'react';
import {
  FaCheckSquare,
  FaRegCircle,
  FaTrash,
  FaPaperPlane,
  FaLinkedin,
  FaNewspaper,
  FaStickyNote,
  FaStar,
  FaBan,
  FaCheckSquare as FaTodo
} from 'react-icons/fa';
import { apiGet, apiPost, apiPut, apiDelete } from '../api';
import CalendarCard from './CalendarCard';

const sampleMessages = [
  { title: 'Service booking due Friday', meta: 'AVIS · 8:12 am' },
  { title: 'Statement ready for download', meta: 'Unified Bank · 7:40 am' },
  { title: 'Lunch still good for Thursday?', meta: 'Sarah · Yesterday' }
];

const sampleLinkedIn = [
  { title: '3 new connection requests', meta: '2 in your industry' },
  { title: 'Post from Alex Chen', meta: '14 likes · 2h ago' },
  { title: '1 new message', meta: 'Recruiter · Yesterday' }
];

const sampleNews = [
  { title: 'Why memory is the next AI battleground', meta: 'The Verge · 2h ago' },
  { title: 'Australia’s grid hits a new renewables record', meta: 'ABC News · 4h ago' },
  { title: 'The quiet return of local-first software', meta: 'Hacker News · 6h ago' }
];

const icons = {
  messages: FaPaperPlane,
  linkedin: FaLinkedin,
  news: FaNewspaper
};

function PlaceholderSection({ id, title, items }) {
  const Icon = icons[id];
  return (
    <section className="portal-card">
      <div className="portal-card-header">
        <h2><Icon className="portal-section-icon" /> {title}</h2>
        <span className="placeholder-badge">Sample</span>
      </div>
      <ul className="portal-list">
        {items.map((item) => (
          <li key={item.title}>
            <span className="portal-item-title">{item.title}</span>
            <span className="portal-item-meta">{item.meta}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Portal({ user, onOpenChat }) {
  const [todos, setTodos] = useState([]);
  const [newTodo, setNewTodo] = useState('');
  const [error, setError] = useState('');
  const [google, setGoogle] = useState({ connected: false, messages: [], events: [], linkedin: [] });
  const [googleError, setGoogleError] = useState('');
  const [keep, setKeep] = useState({ configured: false, notes: [], error: '' });

  useEffect(() => {
    fetchTodos();
    fetchGoogle();
    fetchKeep();
  }, []);

  const fetchKeep = async () => {
    try {
      const notes = await apiGet('/api/google/keep');
      setKeep({ configured: true, notes, error: '' });
    } catch (err) {
      if (err.status === 409) {
        setKeep({ configured: false, notes: [], error: '' });
      } else {
        console.error('Failed to load Keep notes:', err);
        setKeep({ configured: true, notes: [], error: 'Failed to load Google Keep notes.' });
      }
    }
  };

  const fetchGoogle = async () => {
    try {
      const status = await apiGet('/api/google/status');
      if (!status.connected) {
        setGoogle({ connected: false, messages: [], events: [], linkedin: [] });
        setGoogleError('');
        return;
      }
      try {
        const [messages, events, linkedin] = await Promise.all([
          apiGet('/api/google/gmail'),
          apiGet('/api/google/calendar'),
          apiGet('/api/google/linkedin').catch(() => [])
        ]);
        setGoogle({ connected: true, messages, events, linkedin });
        setGoogleError('');
      } catch (err) {
        console.error('Failed to load Google data:', err);
        setGoogle({ connected: true, messages: [], events: [], linkedin: [] });
        setGoogleError('Google is connected, but its data could not be loaded. Reconnect from Settings.');
      }
    } catch (err) {
      console.error('Failed to load Google status:', err);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      const { url } = await apiGet('/api/google/connect');
      window.location.assign(url);
    } catch (err) {
      console.error('Failed to start Google connection:', err);
      setError('Failed to start Google connection.');
    }
  };

  const fetchTodos = async () => {
    try {
      const data = await apiGet('/api/todos');
      setTodos(data);
    } catch (err) {
      console.error('Failed to fetch todos:', err);
      setError('Failed to load tasks.');
    }
  };

  const handleAdd = async (event) => {
    event.preventDefault();
    const text = newTodo.trim();
    if (!text) return;
    try {
      const created = await apiPost('/api/todos', { text });
      setTodos((prev) => [created, ...prev]);
      setNewTodo('');
      setError('');
    } catch (err) {
      console.error('Failed to add task:', err);
      setError('Failed to add task.');
    }
  };

  const handleToggle = async (todo) => {
    try {
      const updated = await apiPut(`/api/todos/${todo._id}`, { completed: !todo.completed });
      setTodos((prev) => prev.map((item) => (item._id === todo._id ? updated : item)));
    } catch (err) {
      console.error('Failed to update task:', err);
      setError('Failed to update task.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiDelete(`/api/todos/${id}`);
      setTodos((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      console.error('Failed to delete task:', err);
      setError('Failed to delete task.');
    }
  };

  const emailGroups = useMemo(() => {
    const groups = { needsYou: [], updates: [], reading: [], noise: [] };
    for (const message of google.messages) {
      const group = groups[message.group] ? message.group : 'needsYou';
      groups[group].push(message);
    }
    return groups;
  }, [google.messages]);

  const senderOf = (message) => {
    const from = message.from || '';
    const match = from.match(/<([^>]+)>/);
    return (match ? match[1] : from).trim();
  };

  const handleEmailRule = async (message, action) => {
    const match = senderOf(message);
    if (!match) return;
    try {
      await apiPost('/api/email-rules', { match, action });
      await fetchGoogle();
    } catch (err) {
      console.error('Failed to save the email rule:', err);
      setGoogleError('Failed to save the email rule.');
    }
  };

  const renderEmail = (message) => (
    <li key={message.id}>
      <a
        className="portal-item-title portal-item-link"
        href={`https://mail.google.com/mail/u/?authuser=${encodeURIComponent(user?.email || '')}#inbox/${message.id}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {message.subject}
      </a>
      <span className="portal-item-meta">
        {message.from} · {message.date}
        <span className="email-actions">
          <button
            type="button"
            className="email-action"
            aria-label={`Mark ${senderOf(message)} important`}
            title="Always important"
            onClick={() => handleEmailRule(message, 'important')}
          >
            <FaStar />
          </button>
          <button
            type="button"
            className="email-action"
            aria-label={`Ignore ${senderOf(message)}`}
            title="Ignore this sender"
            onClick={() => handleEmailRule(message, 'ignore')}
          >
            <FaBan />
          </button>
        </span>
      </span>
    </li>
  );

  const EMAIL_GROUPS = [
    { key: 'needsYou', label: 'Needs you', limit: 5 },
    { key: 'updates', label: 'Updates', limit: 3 },
    { key: 'reading', label: 'Reading', limit: 2 },
    { key: 'noise', label: 'Noise', limit: 0 }
  ];

  const openTasks = todos.filter((todo) => !todo.completed).length;
  const name = user?.email ? user.email.split('@')[0] : '';

  return (
    <div className="portal-container">
      <div className="portal-header">
        <div>
          <h1>Good morning{name ? `, ${name}` : ''}</h1>
          <p className="portal-subtitle">What needs you today</p>
        </div>
        <button className="btn-primary portal-chat-btn" onClick={onOpenChat}>
          Chat
        </button>
      </div>

      <div className="portal-grid">
        <section className="portal-card">
          <div className="portal-card-header">
            <h2><FaPaperPlane className="portal-section-icon" /> Messages & Email</h2>
            {google.connected ? (
              <span className="placeholder-badge live-badge">Gmail</span>
            ) : (
              <span className="placeholder-badge">Sample</span>
            )}
          </div>
          {googleError && <div className="error-message">{googleError}</div>}
          {google.connected ? (
            google.messages.length === 0 ? (
              <p className="empty-state">No unread messages.</p>
            ) : (
              <div className="email-groups">
                {EMAIL_GROUPS.map(({ key, label, limit }) => (
                  emailGroups[key].length > 0 && (
                    <div className="email-group" key={key}>
                      <h3>
                        <span>{label}</span>
                        <span className="portal-count">{emailGroups[key].length}</span>
                      </h3>
                      {limit > 0 && (
                        <ul className="portal-list">
                          {emailGroups[key].slice(0, limit).map(renderEmail)}
                        </ul>
                      )}
                    </div>
                  )
                ))}
              </div>
            )
          ) : (
            <>
              <ul className="portal-list">
                {sampleMessages.map((item) => (
                  <li key={item.title}>
                    <span className="portal-item-title">{item.title}</span>
                    <span className="portal-item-meta">{item.meta}</span>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn-primary connect-google-btn" onClick={handleConnectGoogle}>
                Connect Google
              </button>
            </>
          )}
        </section>
        <section className="portal-card">
          <div className="portal-card-header">
            <h2><FaLinkedin className="portal-section-icon" /> LinkedIn</h2>
            {google.connected ? (
              <span className="placeholder-badge live-badge">LinkedIn</span>
            ) : (
              <span className="placeholder-badge">Sample</span>
            )}
          </div>
          {google.connected ? (
            google.linkedin.length === 0 ? (
              <p className="empty-state">No LinkedIn updates found.</p>
            ) : (
              <ul className="portal-list">
                {google.linkedin.map((item) => (
                  <li key={item.id}>
                    {item.link ? (
                      <a
                        className="portal-item-title portal-item-link"
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {item.title}
                      </a>
                    ) : (
                      <span className="portal-item-title">{item.title}</span>
                    )}
                    <span className="portal-item-meta">{item.summary || item.date}</span>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <ul className="portal-list">
              {sampleLinkedIn.map((item) => (
                <li key={item.title}>
                  <span className="portal-item-title">{item.title}</span>
                  <span className="portal-item-meta">{item.meta}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <PlaceholderSection id="news" title="News" items={sampleNews} />

        <section className="portal-card portal-todos">
          <div className="portal-card-header">
            <h2><FaTodo className="portal-section-icon" /> To-dos</h2>
            <span className="portal-count">{openTasks} open</span>
          </div>

          <form className="todo-form" onSubmit={handleAdd}>
            <input
              type="text"
              value={newTodo}
              onChange={(event) => setNewTodo(event.target.value)}
              placeholder="Add a task"
              aria-label="New task"
            />
            <button type="submit" className="btn-primary">Add</button>
          </form>

          {error && <div className="error-message">{error}</div>}

          <ul className="todo-list">
            {todos.length === 0 ? (
              <li className="empty-state">No tasks yet.</li>
            ) : (
              todos.map((todo) => (
                <li key={todo._id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                  <button
                    type="button"
                    className="todo-toggle"
                    aria-label={todo.completed ? 'Mark incomplete' : 'Mark complete'}
                    onClick={() => handleToggle(todo)}
                  >
                    {todo.completed ? <FaCheckSquare /> : <FaRegCircle />}
                  </button>
                  <span className="todo-text">{todo.text}</span>
                  <button
                    type="button"
                    className="todo-delete"
                    aria-label="Delete task"
                    onClick={() => handleDelete(todo._id)}
                  >
                    <FaTrash />
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="portal-card notes-card">
          <div className="portal-card-header">
            <h2><FaStickyNote className="portal-section-icon" /> Notes</h2>
            <span className="placeholder-badge">{keep.configured ? 'Keep' : 'Setup'}</span>
          </div>
          {keep.error && <div className="error-message">{keep.error}</div>}
          {keep.configured ? (
            keep.notes.length === 0 ? (
              <p className="empty-state">No notes yet.</p>
            ) : (
              <ul className="notes-list">
                {keep.notes.map((note) => (
                  <li key={note.id} className="note-item">
                    <span className="note-title">{note.title}</span>
                    {note.updated && (
                      <span className="note-updated">
                        Updated {new Date(note.updated).toLocaleDateString()}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className="empty-state">
              Google Keep is not configured yet. Add the service account key to see your notes here.
            </p>
          )}
        </section>

        <CalendarCard googleEvents={google.events} />
      </div>
    </div>
  );
}

export default Portal;
