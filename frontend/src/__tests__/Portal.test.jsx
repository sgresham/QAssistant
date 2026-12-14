import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import Portal from '../components/Portal';
import { apiGet, apiPost, apiPut, apiDelete } from '../api';

vi.mock('../api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const todo = {
  _id: 't1',
  text: 'Renew registration',
  completed: false,
  createdAt: '2026-12-14T08:00:00.000Z',
};

function renderPortal(onOpenChat = () => {}) {
  return render(<Portal user={{ email: 'steve@test.com' }} onOpenChat={onOpenChat} />);
}

describe('Daily portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiGet.mockResolvedValue([todo]);
  });

  it('shows four sections', async () => {
    renderPortal();
    await screen.findByText('To-dos');
    expect(screen.getByText('Messages & Email')).toBeInTheDocument();
    expect(screen.getByText('LinkedIn')).toBeInTheDocument();
    expect(screen.getByText('News')).toBeInTheDocument();
    expect(screen.getByText('To-dos')).toBeInTheDocument();
  });

  it('marks integration sections as placeholders', async () => {
    renderPortal();
    await screen.findByText('To-dos');
    expect(screen.getAllByText('Sample')).toHaveLength(3);
  });

  it('chat nav opens the chat view', async () => {
    const onOpenChat = vi.fn();
    renderPortal(onOpenChat);
    await screen.findByText('To-dos');
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(onOpenChat).toHaveBeenCalled();
  });

  it('adds a task', async () => {
    apiPost.mockResolvedValue({ _id: 't2', text: 'Call the bank', completed: false });
    renderPortal();
    await screen.findByText('Renew registration');

    fireEvent.change(screen.getByPlaceholderText('Add a task'), { target: { value: 'Call the bank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/api/todos', { text: 'Call the bank' }));
    expect(await screen.findByText('Call the bank')).toBeInTheDocument();
  });

  it('completes a task', async () => {
    apiPut.mockResolvedValue({ ...todo, completed: true });
    renderPortal();
    await screen.findByText('Renew registration');

    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));

    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/api/todos/t1', { completed: true }));
    expect(await screen.findByRole('button', { name: 'Mark incomplete' })).toBeInTheDocument();
  });

  it('lists gmail messages when connected', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') {
        return Promise.resolve([{ id: 'm1', subject: 'Hello there', from: 'Alex', date: 'Mon, 14 Dec' }]);
      }
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText('Hello there')).toBeInTheDocument();
    expect(screen.getByText('Needs you')).toBeInTheDocument();
  });

  it('shows linkedin items', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') return Promise.resolve([]);
      if (url === '/api/google/calendar') return Promise.resolve([]);
      if (url === '/api/google/linkedin') {
        return Promise.resolve([{
          id: 'li1',
          title: 'New message from Alex',
          summary: 'Alex sent you a message',
          link: 'https://www.linkedin.com/messaging/thread/abc'
        }]);
      }
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText('New message from Alex')).toBeInTheDocument();
  });

  it('opens a linkedin link', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') return Promise.resolve([]);
      if (url === '/api/google/calendar') return Promise.resolve([]);
      if (url === '/api/google/linkedin') {
        return Promise.resolve([{
          id: 'li1',
          title: 'New message from Alex',
          summary: 'Alex sent you a message',
          link: 'https://www.linkedin.com/messaging/thread/abc'
        }]);
      }
      return Promise.resolve([]);
    });

    renderPortal();

    const link = await screen.findByRole('link', { name: 'New message from Alex' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toContain('linkedin.com');
  });

  const manyMessages = Array.from({ length: 12 }, (_, index) => ({
    id: `m${index}`,
    subject: `Message ${index + 1}`,
    from: 'A <a@test.com>',
    date: 'Mon',
    group: 'needsYou'
  }));

  it('opens a modal', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') return Promise.resolve(manyMessages);
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: /Needs you/ }));
    const dialog = screen.getByRole('dialog', { name: 'Needs you' });
    expect(within(dialog).getByText('Message 1')).toBeInTheDocument();
  });

  it('shows more in the modal', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') return Promise.resolve(manyMessages);
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: /Needs you/ }));
    const dialog = screen.getByRole('dialog', { name: 'Needs you' });
    expect(within(dialog).queryByText('Message 12')).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Show more' }));
    expect(within(dialog).getByText('Message 12')).toBeInTheDocument();
  });

  it('splits emails into separate cards', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') {
        return Promise.resolve([
          { id: 'm1', subject: 'Needs', from: 'A <a@test.com>', date: 'Mon', group: 'needsYou' },
          { id: 'm2', subject: 'Update', from: 'B <b@test.com>', date: 'Mon', group: 'updates' },
          { id: 'm3', subject: 'Read', from: 'C <c@test.com>', date: 'Mon', group: 'reading' },
          { id: 'm4', subject: 'Spam offer', from: 'D <d@test.com>', date: 'Mon', group: 'noise' }
        ]);
      }
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText('Needs you')).toBeInTheDocument();
    expect(screen.getByText('Updates')).toBeInTheDocument();
    expect(screen.getByText('Reading')).toBeInTheDocument();
    expect(screen.getByText('Noise')).toBeInTheDocument();
  });

  it('shows email groups', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') {
        return Promise.resolve([
          { id: 'm1', subject: 'Hello there', from: 'Alex <alex@test.com>', date: 'Mon', group: 'needsYou' },
          { id: 'm2', subject: 'Big sale', from: 'Shop <shop@test.com>', date: 'Mon', group: 'noise' }
        ]);
      }
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText('Needs you')).toBeInTheDocument();
    expect(screen.getByText('Noise')).toBeInTheDocument();
  });

  it('saves a sender rule', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') {
        return Promise.resolve([
          { id: 'm1', subject: 'Hello there', from: 'Alex <alex@test.com>', date: 'Mon', group: 'needsYou' }
        ]);
      }
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });
    apiPost.mockResolvedValue([]);

    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: 'Ignore alex@test.com' }));
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/api/email-rules', {
      match: 'alex@test.com',
      action: 'ignore'
    }));
  });

  it('opens a gmail link', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') {
        return Promise.resolve([{ id: 'm1', subject: 'Hello there', from: 'Alex', date: 'Mon' }]);
      }
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    const link = await screen.findByRole('link', { name: 'Hello there' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toContain('mail.google.com');
    expect(link.getAttribute('href')).toContain('#inbox/m1');
  });

  it('shows keep notes', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: false });
      if (url === '/api/google/keep') {
        return Promise.resolve([{ id: 'notes/1', title: 'Shopping list', updated: '2026-12-14T08:00:00Z' }]);
      }
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText('Shopping list')).toBeInTheDocument();
    expect(screen.getByText('Keep')).toBeInTheDocument();
  });

  it('shows keep setup when unavailable', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: false });
      if (url === '/api/google/keep') return Promise.reject({ status: 409 });
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText(/configured yet/)).toBeInTheDocument();
  });

  it('stays connected when data fails', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: true });
      if (url === '/api/google/gmail') return Promise.reject(new Error('failed'));
      if (url === '/api/google/calendar') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByText(/data could not be loaded/)).toBeInTheDocument();
    expect(screen.getByText('Needs you')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect Google' })).not.toBeInTheDocument();
  });

  it('offers a connect action when not connected', async () => {
    apiGet.mockImplementation((url) => {
      if (url === '/api/google/status') return Promise.resolve({ connected: false });
      return Promise.resolve([]);
    });

    renderPortal();

    expect(await screen.findByRole('button', { name: 'Connect Google' })).toBeInTheDocument();
  });

  it('deletes a task', async () => {
    apiDelete.mockResolvedValue({ message: 'Task deleted' });
    renderPortal();
    await screen.findByText('Renew registration');

    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/api/todos/t1'));
    await waitFor(() => expect(screen.queryByText('Renew registration')).not.toBeInTheDocument());
  });
});
