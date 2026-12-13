import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Settings from '../components/Settings';
import { apiGet, apiDelete } from '../api';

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

function renderSettings(user) {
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
    />
  );
}

describe('Settings Users section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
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
});
