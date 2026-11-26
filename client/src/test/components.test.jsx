import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { Pagination } from '../components/ui/Pagination';
import { BarList } from '../components/analytics/BarList';
import { TicketList } from '../components/tickets/TicketList';
import { FilterSelect } from '../components/tickets/TicketFilters';

describe('badges', () => {
  it('priority badge pairs color with an icon and text label', () => {
    const { container } = render(<PriorityBadge priority="urgent" />);
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('status badge shows a human label', () => {
    render(<StatusBadge status="waiting_on_customer" />);
    expect(screen.getByText('Waiting on customer')).toBeInTheDocument();
  });
});

describe('FilterSelect', () => {
  const options = [
    { value: 'urgent', label: 'Urgent' },
    { value: 'high', label: 'High' },
  ];

  it('shows a combined label for multi-value filters coming from dashboard links', () => {
    render(<FilterSelect label="Priority" value="urgent,high" onChange={() => {}} options={options} />);
    expect(screen.getByLabelText('Priority')).toHaveDisplayValue('Urgent + High');
  });

  it('shows "All" when no filter is set and reports changes', async () => {
    const onChange = vi.fn();
    render(<FilterSelect label="Priority" value={undefined} onChange={onChange} options={options} />);
    expect(screen.getByLabelText('Priority')).toHaveDisplayValue('All');
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'high');
    expect(onChange).toHaveBeenCalledWith('high');
  });
});

describe('Pagination', () => {
  it('shows the range and calls back with the next page', async () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pagination={{ page: 2, totalPages: 5, total: 47, limit: 10 }}
        onPageChange={onPageChange}
      />,
    );
    expect(screen.getByText('11-20 of 47')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('disables previous on the first page', () => {
    render(
      <Pagination pagination={{ page: 1, totalPages: 1, total: 3, limit: 10 }} onPageChange={() => {}} />,
    );
    expect(screen.getByRole('button', { name: /previous page/i })).toBeDisabled();
  });
});

describe('BarList', () => {
  it('prints every value and share so color is never the only cue', () => {
    render(
      <BarList
        ranked
        data={[
          { key: 'a', label: 'Billing', value: 1 },
          { key: 'b', label: 'Bug', value: 3 },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveAccessibleName('Bug: 3 (75%)');
    expect(items[1]).toHaveAccessibleName('Billing: 1 (25%)');
  });

  it('renders an empty message when everything is zero', () => {
    render(<BarList data={[{ key: 'a', label: 'A', value: 0 }]} emptyLabel="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});

describe('TicketList', () => {
  const tickets = [
    {
      _id: 't1',
      ticketNumber: 'TKT-1001',
      subject: 'Charged twice',
      description: 'desc',
      category: 'billing',
      priority: 'urgent',
      status: 'open',
      isOverdue: true,
      customer: { name: 'John Carter', email: 'john@test.dev' },
      assignedTo: null,
      ai: { summary: 'Customer was double charged', sentiment: 'frustrated' },
      createdAt: new Date().toISOString(),
      messageCount: 2,
    },
  ];

  it('shows AI insights and customer columns for staff', () => {
    render(
      <MemoryRouter>
        <TicketList tickets={tickets} showCustomer showAI />
      </MemoryRouter>,
    );
    expect(screen.getAllByText('Charged twice')[0].closest('a')).toHaveAttribute('href', '/tickets/t1');
    expect(screen.getByText('Customer was double charged')).toBeInTheDocument();
    expect(screen.getAllByText('Frustrated').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0);
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('hides AI data for customers', () => {
    render(
      <MemoryRouter>
        <TicketList tickets={tickets} />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Customer was double charged')).not.toBeInTheDocument();
    expect(screen.queryByText('Frustrated')).not.toBeInTheDocument();
  });
});
