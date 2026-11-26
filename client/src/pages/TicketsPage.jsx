import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import { Plus, SearchX } from 'lucide-react';
import { useGetTicketsQuery } from '../services/ticketsApi';
import { selectRole } from '../features/auth/authSlice';
import { useTicketQueryParams } from '../hooks/useTicketQueryParams';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/Feedback';
import { Pagination } from '../components/ui/Pagination';
import { TicketFilters } from '../components/tickets/TicketFilters';
import { TicketList, TicketListSkeleton } from '../components/tickets/TicketList';
import { ROLES } from '../utils/constants';

export default function TicketsPage() {
  const role = useSelector(selectRole);
  const isStaff = role !== ROLES.CUSTOMER;
  const { params, update, reset, activeFilterCount } = useTicketQueryParams();
  const { data, isLoading, isFetching, error, refetch } = useGetTicketsQuery(params);

  const title =
    role === ROLES.CUSTOMER ? 'My tickets' : role === ROLES.AGENT ? 'Ticket queue' : 'All tickets';
  const description =
    role === ROLES.AGENT
      ? 'Tickets assigned to you and the unassigned queue'
      : role === ROLES.ADMIN
        ? 'Every ticket across the platform'
        : 'Track your support requests';

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          role === ROLES.CUSTOMER && (
            <Link to="/tickets/new">
              <Button icon={Plus}>New ticket</Button>
            </Link>
          )
        }
      />
      <Card className="overflow-hidden">
        <TicketFilters
          params={params}
          update={update}
          reset={reset}
          activeFilterCount={activeFilterCount}
          isStaff={isStaff}
        />
        <div
          className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}
          aria-busy={isFetching}
        >
          {isLoading ? (
            <TicketListSkeleton />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : data.items.length === 0 ? (
            activeFilterCount ? (
              <EmptyState
                icon={SearchX}
                title="No tickets match these filters"
                description="Try a different search or clear the filters."
                action={
                  <Button variant="secondary" size="sm" onClick={reset}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No tickets yet"
                description={
                  role === ROLES.CUSTOMER
                    ? 'Need help? Open a ticket and our team will get back to you.'
                    : 'New tickets will appear here in real time.'
                }
                action={
                  role === ROLES.CUSTOMER && (
                    <Link to="/tickets/new">
                      <Button size="sm" icon={Plus}>
                        New ticket
                      </Button>
                    </Link>
                  )
                }
              />
            )
          ) : (
            <TicketList tickets={data.items} showCustomer={isStaff} showAI={isStaff} />
          )}
        </div>
        <Pagination
          pagination={data?.pagination}
          onPageChange={(page) => update({ page })}
          onLimitChange={(limit) => update({ limit })}
        />
      </Card>
    </>
  );
}
