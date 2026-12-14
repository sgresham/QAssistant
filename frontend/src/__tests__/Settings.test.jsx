import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Settings from '../components/Settings';
import { apiGet, apiDelete, apiPut } from '../api';

vi.mock('../api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const adminUser = { id: 'me', email: 'steve@test.com', isAdmin: true };
const memberUser = { id: 'me', email: 'member@test.com', isAdmin: false };
const memberRow = {
  id: 'u1',
  email: 'member@test.com',
  isAdmin: false,
  createdAt: '2026-01-02T03:04:05.000Z',
};

function renderSettings(user, onUserChange = () => {}) {
  return render(
    <Settings
      theme="light"
      setTheme={() => {}}
      sidebarPosition="left"
      setSidebarPosition={() => {}}
      aiProviders={[]}
      onAiProvidersChange={() => {}}
      ttsProviders={[]}
      onTtsProvidersChange={() => {}}
      user={user}
      onUserChange={onUserChange}
    />
  );
}

describe('Settings Users section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the Users section for an admin', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/users') return Promise.resolve([memberRow]);
      return Promise.resolve([]);
    });

    renderSettings(adminUser);

    expect(await screen.findByText('Users')).toBeInTheDocument();
    expect(await screen.findByText('member@test.com')).toBeInTheDocument();
  });

  it('hides the Users section from a non-admin', async () => {
    apiGet.mockResolvedValue([]);

    renderSettings(memberUser);

    await screen.findByText('MCP Servers');
    expect(screen.queryByText('Users')).not.toBeInTheDocument();
    expect(apiGet).not.toHaveBeenCalledWith('/api/users');
  });

  it('shows the last login date', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/users') {
        return Promise.resolve([
          { ...memberRow, lastLoginAt: '2026-12-14T08:00:00.000Z' },
          { id: 'u2', email: 'never@test.com', isAdmin: false, createdAt: '2026-01-02T03:04:05.000Z', lastLoginAt: null },
        ]);
      }
      return Promise.resolve([]);
    });

    renderSettings(adminUser);

    expect((await screen.findAllByText(/last login/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Not recorded/)).toBeInTheDocument();
  });

  it('asks for confirmation before deleting a user', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/users') return Promise.resolve([memberRow]);
      return Promise.resolve([]);
    });
    apiDelete.mockResolvedValue({ message: 'User deleted' });

    renderSettings(adminUser);

    const deleteButton = await screen.findByRole('button', { name: 'Delete' });
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalled();
      expect(apiDelete).toHaveBeenCalledWith('/api/users/u1');
    });
  });

  it('removes the row after a confirmed delete', async () => {
    let userCalls = 0;
    apiGet.mockImplementation((url) => {
      if (url === '/api/users') {
        userCalls += 1;
        return Promise.resolve(userCalls === 1 ? [memberRow] : []);
      }
      return Promise.resolve([]);
    });
    apiDelete.mockResolvedValue({ message: 'User deleted' });

    renderSettings(adminUser);

    const deleteButton = await screen.findByRole('button', { name: 'Delete' });
    expect(screen.getByText('member@test.com')).toBeInTheDocument();

    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(screen.queryByText('member@test.com')).not.toBeInTheDocument();
    });
  });

  it('lists connections in settings', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/connections') {
        return Promise.resolve([{
          id: 'google',
          name: 'Google',
          connected: true,
          connectedAt: '2026-12-14T00:00:00.000Z',
          scopes: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly'
        }]);
      }
      return Promise.resolve([]);
    });

    renderSettings(adminUser);

    expect(await screen.findByText('Connected Services')).toBeInTheDocument();
    expect(await screen.findByText('Google')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
  });

  it('offers reconnect', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    apiGet.mockImplementation((url) => {
      if (url === '/api/connections') {
        return Promise.resolve([{ id: 'google', name: 'Google', connected: true, connectedAt: null, scopes: null }]);
      }
      if (url === '/api/google/connect') {
        return Promise.resolve({ url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' });
      }
      return Promise.resolve([]);
    });

    renderSettings(adminUser);

    fireEvent.click(await screen.findByRole('button', { name: 'Reconnect' }));
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith('/api/google/connect');
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    });
  });

  it('disconnects a connection', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/connections') {
        return Promise.resolve([{ id: 'google', name: 'Google', connected: true, connectedAt: null, scopes: null }]);
      }
      return Promise.resolve([]);
    });
    apiDelete.mockResolvedValue({ message: 'Google disconnected' });

    renderSettings(adminUser);

    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/api/google/connection'));
  });

  it('asks for confirmation before disconnect', async () => {
    window.confirm = vi.fn(() => false);
    apiGet.mockImplementation((url) => {
      if (url === '/api/connections') {
        return Promise.resolve([{ id: 'google', name: 'Google', connected: true, connectedAt: null, scopes: null }]);
      }
      return Promise.resolve([]);
    });

    renderSettings(adminUser);

    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(apiDelete).not.toHaveBeenCalled();
  });
});

describe('Settings time zone', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiGet.mockResolvedValue([]);
  });

  it('shows the saved time zone', async () => {
    renderSettings({ ...memberUser, timezone: 'Australia/Perth' });

    expect(await screen.findByLabelText('Time zone')).toHaveValue('Australia/Perth');
  });

  it('saves the chosen time zone', async () => {
    const onUserChange = vi.fn();
    apiPut.mockResolvedValue({ timezone: 'Australia/Melbourne' });

    renderSettings({ ...memberUser, timezone: 'Australia/Sydney' }, onUserChange);

    fireEvent.change(await screen.findByLabelText('Time zone'), { target: { value: 'Australia/Melbourne' } });

    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/api/auth/timezone', {
      timezone: 'Australia/Melbourne'
    }));
    expect(onUserChange).toHaveBeenCalledWith({ ...memberUser, timezone: 'Australia/Melbourne' });
  });
});
