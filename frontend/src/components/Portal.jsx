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
import CardModal from './CardModal';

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

const REFRESH_OPTIONS = [1, 2, 5, 10, 15, 30];
const DEFAULT_REFRESH_MINUTES = 5;

export function greetingFor(timezone = 'Australia/Sydney', now = new Date()) {
  let hour;
  try {
    hour = Number(new Intl.DateTimeFormat('en-AU', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: timezone
    }).format(now));
  } catch {
    hour = now.getHours();
  }
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(value) {
  if (!value) return '';
  const time = Date.parse(value);
  if (Number.isNaN(time)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(time).toLocaleDateString();
}

const newsMeta = (item, showTopic) => [
  showTopic ? item.topicLabel : null,
  item.source,
  timeAgo(item.publishedAt)
].filter(Boolean).join(' · ');

function Portal({ user, onOpenChat, onUserChange }) {
  const [todos, setTodos] = useState([]);
  const [newTodo, setNewTodo] = useState('');
  const [error, setError] = useState('');
  const [google, setGoogle] = useState({ connected: false, messages: [], events: [], linkedin: [] });
  const [googleError, setGoogleError] = useState('');
  const [keep, setKeep] = useState({ configured: false, notes: [], error: '' });
  const [news, setNews] = useState({ topics: [], error: '' });
  const [modal, setModal] = useState(null);
  const [modalLimit, setModalLimit] = useState(10);
  const [newsLimit, setNewsLimit] = useState(3);
  const [refreshMinutes, setRefreshMinutes] = useState(user?.portalRefreshMinutes || DEFAULT_REFRESH_MINUTES);
  const [refreshError, setRefreshError] = useState('');

  useEffect(() => {
    fetchTodos();
    fetchGoogle();
    fetchKeep();
    fetchNews();
  }, []);

  useEffect(() => {
    setRefreshMinutes(user?.portalRefreshMinutes || DEFAULT_REFRESH_MINUTES);
  }, [user?.portalRefreshMinutes]);

  useEffect(() => {
    const timer = setInterval(() => {
      fetchTodos();
      fetchGoogle();
      fetchKeep();
      fetchNews();
    }, refreshMinutes * 60 * 1000);
    return () => clearInterval(timer);
  }, [refreshMinutes]);

  const handleRefreshChange = async (event) => {
    const next = Number(event.target.value);
    const previous = refreshMinutes;
    setRefreshMinutes(next);
    setRefreshError('');
    try {
      const data = await apiPut('/api/auth/portal-refresh', { minutes: next });
      if (onUserChange) onUserChange({ ...user, portalRefreshMinutes: data.portalRefreshMinutes });
    } catch (err) {
      console.error('Failed to save the refresh interval:', err);
      setRefreshMinutes(previous);
      setRefreshError('Failed to save the refresh interval.');
    }
  };

  const refreshNow = () => {
    fetchTodos();
    fetchGoogle();
    fetchKeep();
    fetchNews();
  };

  const fetchNews = async () => {
    try {
      const data = await apiGet('/api/news');
      const topics = Array.isArray(data?.topics)
        ? data.topics.filter((topic) => topic && Array.isArray(topic.items))
        : [];
      setNews({ topics, error: '' });
    } catch (err) {
      console.error('Failed to load news:', err);
      setNews({ topics: [], error: 'Failed to load news.' });
    }
  };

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

  const renderNews = (item, showTopic = false) => (
    <li key={`${item.topic}-${item.link || item.title}`}>
      <a
        className="portal-item-title portal-item-link"
        href={item.link}
        target="_blank"
        rel="noopener noreferrer"
      >
        {item.title}
      </a>
      <span className="portal-item-meta">{newsMeta(item, showTopic)}</span>
    </li>
  );

  const newsHighlights = news.topics.map((topic) => topic.items[0]).filter(Boolean);

  const EMAIL_GROUPS = [
    { key: 'needsYou', label: 'Needs you', limit: 5 },
    { key: 'updates', label: 'Updates', limit: 3 },
    { key: 'reading', label: 'Reading', limit: 2 },
    { key: 'noise', label: 'Noise', limit: 3 }
  ];

  const openTasks = todos.filter((todo) => !todo.completed).length;
  const name = user?.email ? user.email.split('@')[0] : '';

  const renderModalContent = () => {
    if (!modal) return null;

    if (modal.kind === 'email') {
      const items = emailGroups[modal.group] || [];
      return (
        <CardModal
          title={modal.title}
          onClose={() => setModal(null)}
          footer={(
            <>
              <span className="portal-count">{Math.min(modalLimit, items.length)} of {items.length}</span>
              {modalLimit < items.length && (
                <button type="button" className="btn-primary" onClick={() => setModalLimit((limit) => limit + 10)}>
                  Show more
                </button>
              )}
            </>
          )}
        >
          <ul className="portal-list">
            {items.slice(0, modalLimit).map(renderEmail)}
          </ul>
        </CardModal>
      );
    }

    if (modal.kind === 'linkedin') {
      return (
        <CardModal title="LinkedIn" onClose={() => setModal(null)}>
          {google.linkedin.length === 0 ? (
            <p className="empty-state">No LinkedIn updates found.</p>
          ) : (
            <ul className="portal-list">
              {google.linkedin.map((item) => (
                <li key={item.id}>
                  {item.link ? (
                    <a className="portal-item-title portal-item-link" href={item.link} target="_blank" rel="noopener noreferrer">
                      {item.title}
                    </a>
                  ) : (
                    <span className="portal-item-title">{item.title}</span>
                  )}
                  <span className="portal-item-meta">{item.summary || item.date}</span>
                </li>
              ))}
            </ul>
          )}
        </CardModal>
      );
    }

    if (modal.kind === 'news') {
      const hasMore = news.topics.some((topic) => topic.items.length > newsLimit);
      return (
        <CardModal
          title="News"
          onClose={() => setModal(null)}
          footer={hasMore ? (
            <button type="button" className="btn-primary" onClick={() => setNewsLimit((limit) => limit + 5)}>
              Show more
            </button>
          ) : null}
        >
          {news.topics.length === 0 ? (
            <p className="empty-state">No news stories right now.</p>
          ) : (
            news.topics.map((topic) => (
              <section key={topic.key} className="news-group">
                <h3 className="news-group-title">{topic.label}</h3>
                {topic.items.length === 0 ? (
                  <p className="empty-state">No stories right now.</p>
                ) : (
                  <ul className="portal-list">
                    {topic.items.slice(0, newsLimit).map((item) => renderNews(item))}
                  </ul>
                )}
              </section>
            ))
          )}
        </CardModal>
      );
    }

    if (modal.kind === 'todos') {
      return (
        <CardModal title="To-dos" onClose={() => setModal(null)}>
          {todos.length === 0 ? (
            <p className="empty-state">No tasks yet.</p>
          ) : (
            <ul className="portal-list">
              {todos.map((todo) => (
                <li key={todo._id}>
                  <span className="portal-item-title">{todo.text}</span>
                  <span className="portal-item-meta">{todo.completed ? 'Completed' : 'Open'}</span>
                </li>
              ))}
            </ul>
          )}
        </CardModal>
      );
    }

    if (modal.kind === 'notes') {
      return (
        <CardModal title="Notes" onClose={() => setModal(null)}>
          {keep.notes.length === 0 ? (
            <p className="empty-state">No notes yet.</p>
          ) : (
            <ul className="portal-list">
              {keep.notes.map((note) => (
                <li key={note.id}>
                  <span className="portal-item-title">{note.title}</span>
                  <span className="portal-item-meta">
                    {note.updated ? `Updated ${new Date(note.updated).toLocaleDateString()}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardModal>
      );
    }

    return null;
  };

  return (
    <div className="portal-container">
      <div className="portal-header">
        <div>
          <h1>{greetingFor(user?.timezone)}{name ? `, ${name}` : ''}</h1>
          <p className="portal-subtitle">What needs you today</p>
        </div>
        <div className="portal-header-actions">
          <label className="portal-refresh-control">
            <span>Auto-refresh</span>
            <select
              className="portal-refresh-select"
              aria-label="Auto-refresh interval"
              value={refreshMinutes}
              onChange={handleRefreshChange}
            >
              {REFRESH_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>{minutes} min</option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-secondary" onClick={refreshNow}>
            Refresh now
          </button>
          <button className="btn-primary portal-chat-btn" onClick={onOpenChat}>
            Chat
          </button>
        </div>
      </div>
      {refreshError && <div className="error-message">{refreshError}</div>}

      <div className="portal-grid">
        {google.connected ? (
          EMAIL_GROUPS.map(({ key, label, limit }) => (
            <section className="portal-card email-card" key={key}>
              <div className="portal-card-header">
                <h2>
                  <button
                    type="button"
                    className="portal-title-btn"
                    onClick={() => { setModal({ kind: 'email', title: label, group: key }); setModalLimit(10); }}
                  >
                    <FaPaperPlane className="portal-section-icon" /> {label}
                  </button>
                </h2>
                <span className="portal-count">
                  {emailGroups[key].length} {key === 'noise' ? 'filtered' : 'mail'}
                </span>
              </div>
              {key === 'needsYou' && googleError && <div className="error-message">{googleError}</div>}
              {emailGroups[key].length === 0 ? (
                <p className="empty-state">Nothing here.</p>
              ) : (
                <ul className="portal-list">
                  {emailGroups[key].slice(0, limit).map(renderEmail)}
                </ul>
              )}
            </section>
          ))
        ) : (
          <section className="portal-card">
            <div className="portal-card-header">
              <h2><FaPaperPlane className="portal-section-icon" /> Messages & Email</h2>
              <span className="placeholder-badge">Sample</span>
            </div>
            {googleError && <div className="error-message">{googleError}</div>}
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
          </section>
        )}
        <section className="portal-card">
          <div className="portal-card-header">
            <h2>
              <button type="button" className="portal-title-btn" onClick={() => setModal({ kind: 'linkedin', title: 'LinkedIn' })}>
                <FaLinkedin className="portal-section-icon" /> LinkedIn
              </button>
            </h2>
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
        <section className="portal-card">
          <div className="portal-card-header">
            <h2>
              <button
                type="button"
                className="portal-title-btn"
                onClick={() => { setModal({ kind: 'news', title: 'News' }); setNewsLimit(3); }}
              >
                <FaNewspaper className="portal-section-icon" /> News
              </button>
            </h2>
            {newsHighlights.length > 0 ? (
              <span className="placeholder-badge live-badge">Live</span>
            ) : (
              <span className="placeholder-badge">Feed</span>
            )}
          </div>
          {news.error && <div className="error-message">{news.error}</div>}
          {newsHighlights.length === 0 ? (
            <p className="empty-state">No news stories right now.</p>
          ) : (
            <ul className="portal-list">
              {newsHighlights.map((item) => renderNews(item, true))}
            </ul>
          )}
        </section>

        <section className="portal-card portal-todos">
          <div className="portal-card-header">
            <h2>
              <button type="button" className="portal-title-btn" onClick={() => setModal({ kind: 'todos', title: 'To-dos' })}>
                <FaTodo className="portal-section-icon" /> To-dos
              </button>
            </h2>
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
            <h2>
              <button type="button" className="portal-title-btn" onClick={() => setModal({ kind: 'notes', title: 'Notes' })}>
                <FaStickyNote className="portal-section-icon" /> Notes
              </button>
            </h2>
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
      {renderModalContent()}
    </div>
  );
}

export default Portal;
