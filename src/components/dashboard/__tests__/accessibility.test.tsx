/// <reference types="jest" />
import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AISearch } from '@/components/dashboard/AISearch';
import { Filters } from '@/components/dashboard/Filters';
import { LastUpdated } from '@/components/dashboard/LastUpdated';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { useDashboardSystemContext } from '@/context/DashboardSystemContext';
import type { ProcessedData } from '@/types/dashboard';

jest.mock('@/context/DashboardSystemContext', () => ({
  useDashboardSystemContext: jest.fn(),
}));
jest.mock('@/components/ui/use-toast', () => ({ toast: jest.fn() }));

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.clearAllMocks();
});

describe('Dashboard accessibility (issue #87)', () => {
  it('labels the AI search, exposes busy state, and announces the response', async () => {
    let completeRequest!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { completeRequest = resolve; });
    const fetchMock = jest.fn().mockReturnValue(pending);
    globalThis.fetch = fetchMock;

    render(<AISearch data={{} as ProcessedData} />);

    expect(screen.getByRole('search', { name: 'AI insights' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search dashboard insights' }), {
      target: { value: 'Recent contributions' },
    });
    const button = screen.getByRole('button', { name: 'Search dashboard insights' });
    expect(button).toHaveAttribute('aria-busy', 'false');
    fireEvent.click(button);

    expect(fetchMock).toHaveBeenCalledWith('/api/ai/search', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByRole('button', { name: 'Searching dashboard insights' })).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');

    await act(async () => {
      completeRequest({ json: async () => ({ result: 'Dashboard result' }) } as Response);
    });
    const status = await screen.findByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Dashboard result');
    expect(screen.getByRole('button', { name: 'Search dashboard insights' })).toBeEnabled();
  });

  it('labels filter controls and reflects selected partner states', () => {
    const onTechPartnerChange = jest.fn();
    const props = {
      onDateRangeChange: jest.fn(),
      onTechPartnerChange,
      dateRange: undefined,
      selectedPartners: ['Partner A'],
      availablePartners: ['Partner A', 'Partner B'],
    };
    const { rerender } = render(<Filters {...props} />);

    expect(screen.getByRole('region', { name: 'Dashboard filters' })).toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: 'Filter by tech partner, 1 selected' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const selected = screen.getByRole('button', { name: 'Partner A' });
    const unselected = screen.getByRole('button', { name: 'Partner B' });
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(unselected).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(unselected);
    expect(onTechPartnerChange).toHaveBeenCalledWith(['Partner A', 'Partner B']);

    rerender(<Filters {...props} selectedPartners={['Partner A', 'Partner B']} />);
    expect(screen.getByRole('button', { name: 'Filter by tech partner, 2 selected' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Partner B' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('announces refresh status and exposes the icon-only refresh button', () => {
    const context = {
      data: null,
      isLoading: false,
      isError: false,
      isStale: true,
      lastUpdated: 0,
      isFetching: false,
      refresh: jest.fn().mockResolvedValue(undefined),
    };
    const mockedContext = jest.mocked(useDashboardSystemContext);
    mockedContext.mockReturnValue(context);
    const { rerender } = render(<LastUpdated />);

    expect(screen.getByRole('status')).toHaveTextContent('Data is stale');
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('button', { name: 'Refresh dashboard data' })).toHaveAttribute('aria-busy', 'false');

    mockedContext.mockReturnValue({ ...context, isFetching: true });
    rerender(<LastUpdated />);
    const refreshing = screen.getByRole('button', { name: 'Refreshing dashboard data' });
    expect(refreshing).toBeDisabled();
    expect(refreshing).toHaveAttribute('aria-busy', 'true');
  });

  it('keeps quick-action names accessible without exposing decorative icons', () => {
    render(<QuickActions />);
    for (const name of ['Export Report', 'Share Insights', 'Schedule Review']) {
      const button = screen.getByRole('button', { name });
      expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    }
  });
});
