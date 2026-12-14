import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CalendarCard from '../components/CalendarCard';
import { apiGet, apiPost, apiDelete } from '../api';

vi.mock('../api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));

const TODAY = new Date(2026, 11, 2); // Wednesday 2 December 2026

const events = [
  { _id: 'e1', title: 'Dentist', date: '2026-12-02T00:00:00', type: 'event', recurring: false },
  { _id: 'e2', title: 'Project kickoff', date: '2026-12-04T00:00:00', type: 'event', recurring: false },
  { _id: 'e3', title: 'Christmas lunch', date: '2026-12-20T00:00:00', type: 'event', recurring: false },
  { _id: 'e4', title: 'Abbey birthday', date: '1990-12-02T00:00:00', type: 'birthday', recurring: true },
];

function renderCalendar() {
  return render(<CalendarCard today={TODAY} />);
}

function group(name) {
  return screen.getByRole('heading', { name }).closest('.calendar-group');
}

describe('Calendar card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiGet.mockResolvedValue(events);
  });

  it('groups items into Today This week and This month', async () => {
    renderCalendar();
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This month' })).toBeInTheDocument();
  });

  it('places a today event in Today', async () => {
    renderCalendar();
    await screen.findByText('Dentist');
    expect(within(group('Today')).getByText('Dentist')).toBeInTheDocument();
  });

  it('places a this week event in This week', async () => {
    renderCalendar();
    await screen.findByText('Project kickoff');
    expect(within(group('This week')).getByText('Project kickoff')).toBeInTheDocument();
  });

  it('places a this month event in This month', async () => {
    renderCalendar();
    await screen.findByText('Christmas lunch');
    expect(within(group('This month')).getByText('Christmas lunch')).toBeInTheDocument();
  });

  it('recurs a yearly reminder on its month and day', async () => {
    renderCalendar();
    await screen.findByText('Abbey birthday');
    expect(within(group('Today')).getByText('Abbey birthday')).toBeInTheDocument();
  });

  it('opens the calendar modal', async () => {
    renderCalendar();
    await screen.findByText('Dentist');

    fireEvent.click(screen.getByRole('button', { name: /Calendar/ }));
    const dialog = screen.getByRole('dialog', { name: 'Calendar' });
    expect(within(dialog).getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(within(dialog).getByText('Dentist')).toBeInTheDocument();
  });

  it('shows the start time', async () => {
    apiGet.mockResolvedValue([{
      _id: 'e7', title: 'Standup', date: '2026-12-02T00:00:00', type: 'event',
      recurring: false, startTime: '09:30', durationMinutes: 90
    }]);
    renderCalendar();
    await screen.findByText('Standup');
    expect(screen.getByText(/9:30/)).toBeInTheDocument();
  });

  it('shows the duration', async () => {
    apiGet.mockResolvedValue([{
      _id: 'e7', title: 'Standup', date: '2026-12-02T00:00:00', type: 'event',
      recurring: false, startTime: '09:30', durationMinutes: 90
    }]);
    renderCalendar();
    await screen.findByText('Standup');
    expect(screen.getByText(/1h 30m/)).toBeInTheDocument();
  });

  it('opens a google event link', async () => {
    apiGet.mockResolvedValue([]);
    render(
      <CalendarCard
        today={TODAY}
        googleEvents={[{
          id: 'g1',
          title: 'Google standup',
          start: '2026-12-02T09:00:00',
          end: '2026-12-02T09:15:00',
          link: 'https://calendar.google.com/calendar/event?eid=abc'
        }]}
      />
    );

    const link = await screen.findByRole('link', { name: 'Google standup' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toContain('calendar.google.com');
  });

  it('shows google events', async () => {
    apiGet.mockResolvedValue([]);
    render(
      <CalendarCard
        today={TODAY}
        googleEvents={[{ id: 'g1', title: 'Google standup', start: '2026-12-02T09:00:00', end: '2026-12-02T09:15:00' }]}
      />
    );

    await screen.findByText('Google standup');
    expect(within(group('Today')).getByText('Google standup')).toBeInTheDocument();
    expect(screen.getByText('Google')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Google standup' })).not.toBeInTheDocument();
  });

  it('adds an event', async () => {
    apiPost.mockResolvedValue({
      _id: 'e5', title: 'Car service', date: '2026-12-03T00:00:00', type: 'event', recurring: false,
    });
    renderCalendar();
    await screen.findByText('Dentist');

    fireEvent.change(screen.getByPlaceholderText('Event title'), { target: { value: 'Car service' } });
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-12-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/api/calendar-events', {
      title: 'Car service', date: '2026-12-03', type: 'event',
    }));
    expect(await screen.findByText('Car service')).toBeInTheDocument();
  });

  it('deletes an event', async () => {
    apiDelete.mockResolvedValue({ message: 'Event deleted' });
    renderCalendar();
    await screen.findByText('Dentist');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Dentist' }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/api/calendar-events/e1'));
    await waitFor(() => expect(screen.queryByText('Dentist')).not.toBeInTheDocument());
  });
});
