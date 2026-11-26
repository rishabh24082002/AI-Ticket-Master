import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Search, Trash2, UserPlus } from 'lucide-react';
import {
  useCreateUserMutation,
  useDeleteUserMutation,
  useGetUsersQuery,
  useUpdateUserMutation,
} from '../services/usersApi';
import { selectUser } from '../features/auth/authSlice';
import { selectOnlineStaff } from '../features/presence/presenceSlice';
import { useDebounce } from '../hooks/useDebounce';
import { userSchema } from '../utils/schemas';
import { errorMessage, timeAgo } from '../utils/format';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorState } from '../components/ui/Feedback';
import { Pagination } from '../components/ui/Pagination';
import { TicketListSkeleton } from '../components/tickets/TicketList';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'agent', label: 'Agent' },
  { value: 'customer', label: 'Customer' },
];

function CreateUserModal({ open, onClose }) {
  const [createUser, { isLoading }] = useCreateUserMutation();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: { name: '', email: '', password: '', role: 'agent' },
  });

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = async (values) => {
    try {
      const user = await createUser(values).unwrap();
      toast.success(`${user.name} added as ${user.role}`);
      close();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add user"
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="create-user" loading={isLoading}>
            Create user
          </Button>
        </>
      }
    >
      <form id="create-user" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full name" error={errors.name?.message} {...register('name')} />
        <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
        <Input
          label="Temporary password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint="Share it securely; the user can change it from their profile."
          {...register('password')}
        />
        <Select label="Role" options={ROLE_OPTIONS} error={errors.role?.message} {...register('role')} />
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const me = useSelector(selectUser);
  const online = useSelector(selectOnlineStaff);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useGetUsersQuery({
    page,
    limit,
    role,
    isActive: status,
    search: debounced,
  });
  const [updateUser] = useUpdateUserMutation();
  const [deleteUser] = useDeleteUserMutation();

  const act = async (promise, msg) => {
    try {
      await promise.unwrap();
      toast.success(msg);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const filterChange = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Users"
        description="Manage admins, agents and customers"
        actions={
          <Button icon={UserPlus} onClick={() => setCreateOpen(true)}>
            Add user
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or email"
              aria-label="Search users"
              className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <Select
            options={ROLE_OPTIONS}
            placeholder="All roles"
            value={role}
            onChange={filterChange(setRole)}
            aria-label="Filter by role"
            className="sm:w-40"
          />
          <Select
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Deactivated' },
            ]}
            placeholder="Any status"
            value={status}
            onChange={filterChange(setStatus)}
            aria-label="Filter by status"
            className="sm:w-40"
          />
        </div>

        <div className={isFetching && !isLoading ? 'opacity-60' : undefined}>
          {isLoading ? (
            <TicketListSkeleton rows={5} />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : data.items.length === 0 ? (
            <EmptyState title="No users found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      User
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="hidden px-4 py-3 md:table-cell">
                      Last login
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((u) => {
                    const self = u._id === me._id;
                    return (
                      <tr key={u._id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={u.name}
                              online={u.role !== 'customer' ? online.includes(u._id) : undefined}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">
                                {u.name}{' '}
                                {self && <span className="text-xs font-normal text-slate-500">(you)</span>}
                              </p>
                              <p className="truncate text-xs text-slate-500">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            disabled={self}
                            aria-label={`Role of ${u.name}`}
                            onChange={(e) =>
                              act(updateUser({ id: u._id, role: e.target.value }), 'Role updated')
                            }
                            className="h-8 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-100"
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          {u.isActive ? (
                            <Badge tone="green">Active</Badge>
                          ) : (
                            <Badge tone="gray">Deactivated</Badge>
                          )}
                        </td>
                        <td className="hidden px-4 py-3 text-slate-500 md:table-cell">
                          {u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={self}
                              onClick={() =>
                                act(
                                  updateUser({ id: u._id, isActive: !u.isActive }),
                                  u.isActive ? 'User deactivated' : 'User reactivated',
                                )
                              }
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={self}
                              aria-label={`Delete ${u.name}`}
                              className="text-red-600 hover:bg-red-50"
                              onClick={() =>
                                window.confirm(`Delete ${u.name}? This cannot be undone.`) &&
                                act(deleteUser(u._id), 'User deleted')
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Pagination
          pagination={data?.pagination}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
        />
      </Card>
      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
