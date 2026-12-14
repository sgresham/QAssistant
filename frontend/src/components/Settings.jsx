import React, { useState, useEffect } from 'react';
import { apiGet, apiPost, apiPut, apiDelete } from '../api';

const TIMEZONES = [
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Brisbane',
  'Australia/Adelaide',
  'Australia/Perth',
  'Australia/Hobart',
  'Australia/Darwin',
  'Pacific/Auckland',
  'UTC',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles'
];

function Settings({ theme, setTheme, sidebarPosition, setSidebarPosition, aiProviders, onAiProvidersChange, ttsProviders, onTtsProvidersChange, user, onUserChange }) {
  const [mcpServers, setMcpServers] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingServer, setEditingServer] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    url: '',
    headers: '{}'
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // AI Provider State
  const [isProviderModalOpen, setIsProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);
  const [providerFormData, setProviderFormData] = useState({
    name: '',
    baseUrl: '',
    apiKey: '',
    models: ''
  });
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerError, setProviderError] = useState('');

  // TTS Provider State
  const [isTtsModalOpen, setIsTtsModalOpen] = useState(false);
  const [editingTtsProvider, setEditingTtsProvider] = useState(null);
  const [ttsFormData, setTtsFormData] = useState({
    name: '',
    apiKey: '',
    defaultVoice: ''
  });
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState('');

  // Connected Services State
  const [connections, setConnections] = useState([]);
  const [connectionsError, setConnectionsError] = useState('');

  // User Administration State
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [timezone, setTimezone] = useState(user?.timezone || 'Australia/Sydney');
  const [timezoneError, setTimezoneError] = useState('');
  const isAdmin = !!user?.isAdmin;

  useEffect(() => {
    setTimezone(user?.timezone || 'Australia/Sydney');
  }, [user?.timezone]);

  const handleTimezoneChange = async (event) => {
    const next = event.target.value;
    const previous = timezone;
    setTimezone(next);
    try {
      const data = await apiPut('/api/auth/timezone', { timezone: next });
      setTimezoneError('');
      if (onUserChange) onUserChange({ ...user, timezone: data.timezone });
    } catch (err) {
      console.error('Failed to save the time zone:', err);
      setTimezone(previous);
      setTimezoneError('Failed to save the time zone.');
    }
  };

  useEffect(() => {
    fetchMcpServers();
    fetchConnections();
    if (isAdmin) fetchUsers();
  }, [isAdmin]);

  const fetchConnections = async () => {
    try {
      const data = await apiGet('/api/connections');
      setConnections(data);
      setConnectionsError('');
    } catch (err) {
      console.error('Failed to fetch connected services:', err);
      setConnectionsError('Failed to load connected services.');
    }
  };

  const handleReconnect = async (id) => {
    try {
      const { url } = await apiGet(`/api/${id}/connect`);
      window.location.assign(url);
    } catch (err) {
      console.error('Failed to start the connection:', err);
      setConnectionsError('Failed to start the connection.');
    }
  };

  const handleDisconnect = async (id) => {
    if (!window.confirm('Disconnect this service? Its stored connection will be removed.')) return;
    try {
      await apiDelete(`/api/${id}/connection`);
      fetchConnections();
    } catch (err) {
      console.error('Failed to disconnect the service:', err);
      setConnectionsError('Failed to disconnect the service.');
    }
  };

  const scopeLabels = {
    'https://www.googleapis.com/auth/gmail.readonly': 'Gmail (read)',
    'https://www.googleapis.com/auth/calendar.readonly': 'Calendar (read)'
  };

  const summarizeScopes = (scopes) => scopes
    .split(' ')
    .map((scope) => scopeLabels[scope] || scope.split('/').pop())
    .join(', ');

  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const data = await apiGet('/api/users');
      setUsers(data);
      setUsersError('');
    } catch (err) {
      console.error('Failed to fetch users:', err);
      setUsersError('Failed to load users.');
    } finally {
      setUsersLoading(false);
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm('Delete this user and all of their conversations and settings?')) return;
    try {
      await apiDelete(`/api/users/${id}`);
      fetchUsers();
    } catch (err) {
      console.error('Failed to delete user:', err);
      setUsersError(err.message || 'Failed to delete user.');
    }
  };

  const fetchMcpServers = async () => {
    try {
      const data = await apiGet('/api/mcp-servers');
      setMcpServers(data);
    } catch (err) {
      console.error('Failed to fetch MCP servers:', err);
      setError('Failed to load MCP servers.');
    }
  };

  const handleOpenModal = (server = null) => {
    if (server) {
      setEditingServer(server);
      setFormData({
        name: server.name,
        url: server.url,
        headers: JSON.stringify(server.headers || {}, null, 2)
      });
    } else {
      setEditingServer(null);
      setFormData({
        name: '',
        url: '',
        headers: '{}'
      });
    }
    setIsModalOpen(true);
    setError('');
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingServer(null);
    setError('');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      let headersObj = {};
      try {
        headersObj = JSON.parse(formData.headers);
      } catch (e) {
        setError('Invalid JSON in headers field.');
        setLoading(false);
        return;
      }

      const payload = {
        name: formData.name,
        url: formData.url,
        headers: headersObj
      };

      if (editingServer) {
        await apiPut(`/api/mcp-servers/${editingServer._id}`, payload);
      } else {
        await apiPost('/api/mcp-servers', payload);
      }

      handleCloseModal();
      fetchMcpServers();
    } catch (err) {
      console.error('Failed to save MCP server:', err);
      setError(err.message || 'Failed to save MCP server.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (server) => {
    try {
      await apiPut(`/api/mcp-servers/${server._id}`, { enabled: !server.enabled });
      fetchMcpServers();
    } catch (err) {
      console.error('Failed to toggle MCP server:', err);
      setError('Failed to toggle MCP server.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this MCP server?')) return;

    try {
      await apiDelete(`/api/mcp-servers/${id}`);
      fetchMcpServers();
    } catch (err) {
      console.error('Failed to delete MCP server:', err);
      setError('Failed to delete MCP server.');
    }
  };

  // AI Provider Handlers
  const handleOpenProviderModal = (provider = null) => {
    if (provider) {
      setEditingProvider(provider);
      setProviderFormData({
        name: provider.name,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey || '',
        models: (provider.models || []).join(', ')
      });
    } else {
      setEditingProvider(null);
      setProviderFormData({
        name: '',
        baseUrl: '',
        apiKey: '',
        models: ''
      });
    }
    setIsProviderModalOpen(true);
    setProviderError('');
  };

  const handleCloseProviderModal = () => {
    setIsProviderModalOpen(false);
    setEditingProvider(null);
    setProviderError('');
  };

  const handleProviderChange = (e) => {
    const { name, value } = e.target;
    setProviderFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleProviderSubmit = async (e) => {
    e.preventDefault();
    setProviderLoading(true);
    setProviderError('');

    try {
      const modelsArray = providerFormData.models
        .split(',')
        .map(m => m.trim())
        .filter(m => m.length > 0);

      const payload = {
        name: providerFormData.name,
        baseUrl: providerFormData.baseUrl,
        apiKey: providerFormData.apiKey,
        models: modelsArray
      };

      if (editingProvider) {
        await apiPut(`/api/ai-providers/${editingProvider._id}`, payload);
      } else {
        await apiPost('/api/ai-providers', payload);
      }

      handleCloseProviderModal();
      if (onAiProvidersChange) onAiProvidersChange();
    } catch (err) {
      console.error('Failed to save AI provider:', err);
      setProviderError(err.message || 'Failed to save AI provider.');
    } finally {
      setProviderLoading(false);
    }
  };

  const handleToggleProvider = async (provider) => {
    try {
      await apiPut(`/api/ai-providers/${provider._id}`, { enabled: !provider.enabled });
      if (onAiProvidersChange) onAiProvidersChange();
    } catch (err) {
      console.error('Failed to toggle AI provider:', err);
      setError('Failed to toggle AI provider.');
    }
  };

  const handleDeleteProvider = async (id) => {
    if (!window.confirm('Are you sure you want to delete this AI provider?')) return;
    try {
      await apiDelete(`/api/ai-providers/${id}`);
      if (onAiProvidersChange) onAiProvidersChange();
    } catch (err) {
      console.error('Failed to delete AI provider:', err);
      setProviderError('Failed to delete AI provider.');
    }
  };

  // TTS Provider Handlers
  const handleOpenTtsModal = (provider = null) => {
    if (provider) {
      setEditingTtsProvider(provider);
      setTtsFormData({
        name: provider.name,
        apiKey: provider.apiKey || '',
        defaultVoice: provider.defaultVoice || ''
      });
    } else {
      setEditingTtsProvider(null);
      setTtsFormData({
        name: '',
        apiKey: '',
        defaultVoice: ''
      });
    }
    setIsTtsModalOpen(true);
    setTtsError('');
  };

  const handleCloseTtsModal = () => {
    setIsTtsModalOpen(false);
    setEditingTtsProvider(null);
    setTtsError('');
  };

  const handleTtsChange = (e) => {
    const { name, value } = e.target;
    setTtsFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleTtsSubmit = async (e) => {
    e.preventDefault();
    setTtsLoading(true);
    setTtsError('');

    try {
      const payload = {
        name: ttsFormData.name,
        apiKey: ttsFormData.apiKey,
        defaultVoice: ttsFormData.defaultVoice || undefined
      };

      if (editingTtsProvider) {
        await apiPut(`/api/tts-providers/${editingTtsProvider._id}`, payload);
      } else {
        await apiPost('/api/tts-providers', payload);
      }

      handleCloseTtsModal();
      if (onTtsProvidersChange) onTtsProvidersChange();
    } catch (err) {
      console.error('Failed to save TTS provider:', err);
      setTtsError(err.message || 'Failed to save TTS provider.');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleToggleTts = async (provider) => {
    try {
      await apiPut(`/api/tts-providers/${provider._id}`, { enabled: !provider.enabled });
      if (onTtsProvidersChange) onTtsProvidersChange();
    } catch (err) {
      console.error('Failed to toggle TTS provider:', err);
      setError('Failed to toggle TTS provider.');
    }
  };

  const handleDeleteTts = async (id) => {
    if (!window.confirm('Are you sure you want to delete this TTS provider?')) return;
    try {
      await apiDelete(`/api/tts-providers/${id}`);
      if (onTtsProvidersChange) onTtsProvidersChange();
    } catch (err) {
      console.error('Failed to delete TTS provider:', err);
      setTtsError('Failed to delete TTS provider.');
    }
  };

  return (
    <div className="settings-container">
      <div className="settings-group">
        <h3>Theme</h3>
        <div className="pill-group">
          {['light', 'subtle-dark', 'high-contrast'].map(t => (
            <button
              key={t}
              className={`pill-btn ${theme === t ? 'active' : ''}`}
              onClick={() => { setTheme(t); localStorage.setItem('theme', t); }}
            >
              {t === 'light' ? 'Light' : t === 'subtle-dark' ? 'Subtle Dark' : 'High-Contrast'}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h3>Sidebar Position</h3>
        <div className="pill-group">
          {['left', 'right'].map(pos => (
            <button
              key={pos}
              className={`pill-btn ${sidebarPosition === pos ? 'active' : ''}`}
              onClick={() => { setSidebarPosition(pos); localStorage.setItem('sidebarPosition', pos); }}
            >
              {pos.charAt(0).toUpperCase() + pos.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h3>Time Zone</h3>
        {timezoneError && <div className="error-message">{timezoneError}</div>}
        <select
          className="settings-select"
          aria-label="Time zone"
          value={timezone}
          onChange={handleTimezoneChange}
        >
          {TIMEZONES.map((zone) => (
            <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <p className="settings-hint">Used for the portal greeting and dates. Defaults to Australia/Sydney.</p>
      </div>

      <div className="settings-group">
        <h3>Connected Services</h3>
        {connectionsError && <div className="error-message">{connectionsError}</div>}
        <div className="mcp-servers-list">
          {connections.length === 0 ? (
            <p className="empty-state">No services available.</p>
          ) : (
            connections.map(connection => (
              <div key={connection.id} className="mcp-server-card">
                <div className="mcp-server-info">
                  <div className="mcp-server-header">
                    <h3>{connection.name}</h3>
                    <span className={`connection-state ${connection.connected ? 'connected' : 'disconnected'}`}>
                      {connection.connected ? 'Connected' : 'Not connected'}
                    </span>
                  </div>
                  {connection.connected && connection.connectedAt && (
                    <p className="mcp-url">Connected {new Date(connection.connectedAt).toLocaleDateString()}</p>
                  )}
                  {connection.connected && connection.scopes && (
                    <p className="mcp-headers">Scopes: {summarizeScopes(connection.scopes)}</p>
                  )}
                </div>
                <div className="mcp-server-actions">
                  {connection.connected ? (
                    <>
                      <button className="btn-secondary" onClick={() => handleReconnect(connection.id)}>
                        Reconnect
                      </button>
                      <button className="btn-danger" onClick={() => handleDisconnect(connection.id)}>
                        Disconnect
                      </button>
                    </>
                  ) : (
                    <button className="btn-primary" onClick={() => handleReconnect(connection.id)}>
                      Connect
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <hr className="settings-divider" />

      <div className="settings-header">
        <h2>MCP Servers</h2>
        <button className="btn-primary" onClick={() => handleOpenModal()}>
          Add New Server
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="mcp-servers-list">
        {mcpServers.length === 0 ? (
          <p className="empty-state">No MCP servers configured. Add one to get started.</p>
        ) : (
          mcpServers.map(server => (
            <div key={server._id} className={`mcp-server-card ${server.enabled === false ? 'mcp-disabled' : ''}`}>
              <div className="mcp-server-info">
                <div className="mcp-server-header">
                  <h3>{server.name}</h3>
                  <label className="toggle-switch" title={server.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}>
                    <input
                      type="checkbox"
                      checked={server.enabled !== false}
                      onChange={() => handleToggle(server)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>
                <p className="mcp-url">{server.url}</p>
                {Object.keys(server.headers || {}).length > 0 && (
                  <p className="mcp-headers">
                    Headers: {JSON.stringify(server.headers)}
                  </p>
                )}
              </div>
              <div className="mcp-server-actions">
                <button className="btn-secondary" onClick={() => handleOpenModal(server)}>
                  Edit
                </button>
                <button className="btn-danger" onClick={() => handleDelete(server._id)}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <hr className="settings-divider" />

      <div className="settings-header">
        <h2>AI Providers</h2>
        <button className="btn-primary" onClick={() => handleOpenProviderModal()}>
          Add New Provider
        </button>
      </div>

      {providerError && <div className="error-message">{providerError}</div>}

      <div className="mcp-servers-list">
        {aiProviders.length === 0 ? (
          <p className="empty-state">No AI providers configured. Add one to get started, or the system will use the default LLAMA_ENDPOINT from environment.</p>
        ) : (
          aiProviders.map(provider => (
            <div key={provider._id} className={`mcp-server-card ${provider.enabled === false ? 'mcp-disabled' : ''}`}>
              <div className="mcp-server-info">
                <div className="mcp-server-header">
                  <h3>{provider.name}</h3>
                  <label className="toggle-switch" title={provider.enabled ? 'Enabled' : 'Disabled'}>
                    <input
                      type="checkbox"
                      checked={provider.enabled !== false}
                      onChange={() => handleToggleProvider(provider)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>
                <p className="mcp-url">{provider.baseUrl}</p>
                {provider.models && provider.models.length > 0 && (
                  <p className="mcp-headers">Models: {provider.models.join(', ')}</p>
                )}
                {provider.apiKey && (
                  <p className="mcp-headers">API Key: {'*'.repeat(Math.min(20, provider.apiKey.length))}</p>
                )}
              </div>
              <div className="mcp-server-actions">
                <button className="btn-secondary" onClick={() => handleOpenProviderModal(provider)}>
                  Edit
                </button>
                <button className="btn-danger" onClick={() => handleDeleteProvider(provider._id)}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {isProviderModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>{editingProvider ? 'Edit AI Provider' : 'Add New AI Provider'}</h3>
            <form onSubmit={handleProviderSubmit}>
              <div className="form-group">
                <label htmlFor="provider-name">Name</label>
                <input
                  type="text"
                  id="provider-name"
                  name="name"
                  value={providerFormData.name}
                  onChange={handleProviderChange}
                  required
                  placeholder="e.g., DeepSeek, OpenAI, Local"
                />
              </div>
              <div className="form-group">
                <label htmlFor="provider-baseUrl">Base URL</label>
                <input
                  type="text"
                  id="provider-baseUrl"
                  name="baseUrl"
                  value={providerFormData.baseUrl}
                  onChange={handleProviderChange}
                  required
                  placeholder="e.g., https://api.deepseek.com/v1"
                />
              </div>
              <div className="form-group">
                <label htmlFor="provider-apiKey">API Key</label>
                <input
                  type="password"
                  id="provider-apiKey"
                  name="apiKey"
                  value={providerFormData.apiKey}
                  onChange={handleProviderChange}
                  placeholder="sk-..."
                />
              </div>
              <div className="form-group">
                <label htmlFor="provider-models">Models (comma-separated)</label>
                <input
                  type="text"
                  id="provider-models"
                  name="models"
                  value={providerFormData.models}
                  onChange={handleProviderChange}
                  placeholder="e.g., deepseek-chat, deepseek-reasoner"
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={handleCloseProviderModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={providerLoading}>
                  {providerLoading ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <hr className="settings-divider" />

      <div className="settings-header">
        <h2>Text-to-Speech</h2>
        <button className="btn-primary" onClick={() => handleOpenTtsModal()}>
          Add TTS Provider
        </button>
      </div>

      {ttsError && <div className="error-message">{ttsError}</div>}

      <div className="mcp-servers-list">
        {ttsProviders.length === 0 ? (
          <p className="empty-state">No TTS providers configured. Add an ElevenLabs API key to enable text-to-speech.</p>
        ) : (
          ttsProviders.map(provider => (
            <div key={provider._id} className={`mcp-server-card ${provider.enabled === false ? 'mcp-disabled' : ''}`}>
              <div className="mcp-server-info">
                <div className="mcp-server-header">
                  <h3>{provider.name}</h3>
                  <label className="toggle-switch" title={provider.enabled ? 'Enabled' : 'Disabled'}>
                    <input
                      type="checkbox"
                      checked={provider.enabled !== false}
                      onChange={() => handleToggleTts(provider)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>
                {provider.apiKey && (
                  <p className="mcp-headers">API Key: {'*'.repeat(Math.min(20, provider.apiKey.length))}</p>
                )}
                <p className="mcp-headers">Default Voice: {provider.defaultVoice || '7p1Ofvcwsv7UBPoFNcpI (Julian)'}</p>
              </div>
              <div className="mcp-server-actions">
                <button className="btn-secondary" onClick={() => handleOpenTtsModal(provider)}>
                  Edit
                </button>
                <button className="btn-danger" onClick={() => handleDeleteTts(provider._id)}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {isAdmin && (
        <>
          <hr className="settings-divider" />

          <div className="settings-header">
            <h2>Users</h2>
            <span className="users-count">{users.length} registered</span>
          </div>

          {usersError && <div className="error-message">{usersError}</div>}

          <div className="mcp-servers-list">
            {usersLoading ? (
              <p className="empty-state">Loading users...</p>
            ) : users.length === 0 ? (
              <p className="empty-state">No registered users.</p>
            ) : (
              users.map(account => (
                <div key={account.id} className="mcp-server-card">
                  <div className="mcp-server-info">
                    <div className="mcp-server-header">
                      <h3>{account.email}</h3>
                      {account.isAdmin && <span className="user-badge">Admin</span>}
                    </div>
                    <p className="mcp-url">Joined {new Date(account.createdAt).toLocaleDateString()}</p>
                    <p className="mcp-headers">
                      Last login: {account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString() : 'Not recorded'}
                    </p>
                  </div>
                  <div className="mcp-server-actions">
                    {account.id === user?.id ? (
                      <span className="user-self">You</span>
                    ) : (
                      <button
                        className="btn-danger"
                        onClick={() => handleDeleteUser(account.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {isTtsModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>{editingTtsProvider ? 'Edit TTS Provider' : 'Add TTS Provider'}</h3>
            <form onSubmit={handleTtsSubmit}>
              <div className="form-group">
                <label htmlFor="tts-name">Name</label>
                <input
                  type="text"
                  id="tts-name"
                  name="name"
                  value={ttsFormData.name}
                  onChange={handleTtsChange}
                  required
                  placeholder="e.g., ElevenLabs"
                />
              </div>
              <div className="form-group">
                <label htmlFor="tts-apiKey">API Key</label>
                <input
                  type="password"
                  id="tts-apiKey"
                  name="apiKey"
                  value={ttsFormData.apiKey}
                  onChange={handleTtsChange}
                  placeholder="sk-..."
                />
              </div>
              <div className="form-group">
                <label htmlFor="tts-voice">Default Voice ID</label>
                <input
                  type="text"
                  id="tts-voice"
                  name="defaultVoice"
                  value={ttsFormData.defaultVoice}
                  onChange={handleTtsChange}
                  placeholder="7p1Ofvcwsv7UBPoFNcpI (Julian)"
                />
                <small style={{ color: '#888', display: 'block', marginTop: '4px' }}>
                  Find voice IDs at elevenlabs.io/app/voice-library
                </small>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={handleCloseTtsModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={ttsLoading}>
                  {ttsLoading ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>{editingServer ? 'Edit MCP Server' : 'Add New MCP Server'}</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="name">Name</label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  placeholder="e.g., My Custom Tool Server"
                />
              </div>
              <div className="form-group">
                <label htmlFor="url">URL</label>
                <input
                  type="text"
                  id="url"
                  name="url"
                  value={formData.url}
                  onChange={handleChange}
                  required
                  placeholder="e.g., http://localhost:3002/mcp"
                />
              </div>
              <div className="form-group">
                <label htmlFor="headers">Headers (JSON)</label>
                <textarea
                  id="headers"
                  name="headers"
                  value={formData.headers}
                  onChange={handleChange}
                  rows={4}
                  placeholder='{"Authorization": "Bearer token"}'
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Settings;
