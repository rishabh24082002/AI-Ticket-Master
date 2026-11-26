import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { loggedOut, setCredentials } from '../features/auth/authSlice';
import { API_URL } from '../utils/config';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  credentials: 'include',
  prepareHeaders(headers, { getState }) {
    const token = getState().auth.accessToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('X-Requested-With', 'XMLHttpRequest');
    return headers;
  },
});

let refreshPromise = null;

export async function refreshSession(api, extraOptions) {
  refreshPromise ??= (async () => {
    const result = await rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extraOptions);
    if (result.data?.data?.accessToken) {
      api.dispatch(setCredentials(result.data.data));
      return true;
    }
    api.dispatch(loggedOut());
    return false;
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

async function baseQueryWithReauth(args, api, extraOptions) {
  let result = await rawBaseQuery(args, api, extraOptions);
  const url = typeof args === 'string' ? args : args.url;

  if (result.error?.status === 401 && !AUTH_PATHS.includes(url)) {
    if (await refreshSession(api, extraOptions)) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }
  return result;
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Ticket', 'Messages', 'Stats', 'Analytics', 'User', 'Agents'],
  endpoints: () => ({}),
});

export const unwrap = (response) => response.data;
