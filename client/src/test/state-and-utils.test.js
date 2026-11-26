import authReducer, { loggedOut, setCredentials, updateUser } from '../features/auth/authSlice';
import notificationsReducer, {
  allRead,
  notificationReceived,
  selectUnreadCount,
} from '../features/notifications/notificationsSlice';
import { errorMessage, formatHours, initials, timeAgo } from '../utils/format';
import { pageList } from '../utils/pagination';
import { ticketSchema, registerSchema } from '../utils/schemas';

describe('authSlice', () => {
  const user = { _id: '1', name: 'Jane', role: 'agent' };

  it('stores credentials and marks the session authenticated', () => {
    const s = authReducer(undefined, setCredentials({ user, accessToken: 't' }));
    expect(s).toEqual({ user, accessToken: 't', status: 'authenticated' });
  });

  it('merges profile updates and clears everything on logout', () => {
    let s = authReducer(undefined, setCredentials({ user, accessToken: 't' }));
    s = authReducer(s, updateUser({ name: 'Janet' }));
    expect(s.user.name).toBe('Janet');
    s = authReducer(s, loggedOut());
    expect(s).toEqual({ user: null, accessToken: null, status: 'unauthenticated' });
  });
});

describe('notificationsSlice', () => {
  it('prepends notifications, counts unread and marks all read', () => {
    let s = notificationsReducer(undefined, notificationReceived({ title: 'A' }));
    s = notificationsReducer(s, notificationReceived({ title: 'B' }));
    expect(s.items.map((n) => n.title)).toEqual(['B', 'A']);
    expect(selectUnreadCount({ notifications: s })).toBe(2);
    s = notificationsReducer(s, allRead());
    expect(selectUnreadCount({ notifications: s })).toBe(0);
  });

  it('caps the list at 30 items', () => {
    let s;
    for (let i = 0; i < 40; i += 1) s = notificationsReducer(s, notificationReceived({ title: String(i) }));
    expect(s.items).toHaveLength(30);
    expect(s.items[0].title).toBe('39');
  });
});

describe('format utils', () => {
  it('formats relative times', () => {
    expect(timeAgo(new Date())).toBe('just now');
    expect(timeAgo(new Date(Date.now() - 2 * 3600_000))).toBe('2 hours ago');
    expect(timeAgo(null)).toBe('-');
  });

  it('formats durations in hours', () => {
    expect(formatHours(0.5)).toBe('30m');
    expect(formatHours(5)).toBe('5.0h');
    expect(formatHours(72)).toBe('3.0d');
    expect(formatHours(null)).toBe('-');
  });

  it('builds initials', () => {
    expect(initials('Priya Sharma')).toBe('PS');
    expect(initials('madonna')).toBe('M');
  });

  it('extracts readable messages from RTK Query errors', () => {
    expect(errorMessage({ data: { message: 'Nope' } })).toBe('Nope');
    expect(
      errorMessage({ data: { message: 'Validation failed', details: [{ message: 'A' }, { message: 'B' }] } }),
    ).toBe('A, B');
    expect(errorMessage({ error: 'TypeError: Failed to fetch' })).toBe('TypeError: Failed to fetch');
  });
});

describe('pageList', () => {
  it('collapses long ranges with ellipses', () => {
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(5, 10)).toEqual([1, '…', 4, 5, 6, '…', 10]);
    expect(pageList(2, 4)).toEqual([1, 2, 3, 4]);
  });
});

describe('client schemas mirror server rules', () => {
  it('rejects short ticket subjects', () => {
    expect(ticketSchema.safeParse({ subject: 'Hi', description: 'long enough description' }).success).toBe(
      false,
    );
  });

  it('requires matching passwords with a letter and digit', () => {
    const base = { name: 'Jane', email: 'jane@x.dev' };
    expect(
      registerSchema.safeParse({ ...base, password: 'password1', confirmPassword: 'password2' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...base, password: 'password', confirmPassword: 'password' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...base, password: 'password1', confirmPassword: 'password1' }).success,
    ).toBe(true);
  });
});
