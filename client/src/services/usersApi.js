import { baseApi, unwrap } from './baseApi';

const clean = (p = {}) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export const usersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getUsers: build.query({
      query: (params) => ({ url: '/users', params: clean(params) }),
      transformResponse: unwrap,
      providesTags: (r) => [
        { type: 'User', id: 'LIST' },
        ...(r?.items ?? []).map((u) => ({ type: 'User', id: u._id })),
      ],
    }),
    getAgents: build.query({
      query: () => '/users/agents',
      transformResponse: (r) => r.data.agents,
      providesTags: ['Agents'],
    }),
    createUser: build.mutation({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      transformResponse: (r) => r.data.user,
      invalidatesTags: [{ type: 'User', id: 'LIST' }, 'Agents', 'Analytics'],
    }),
    updateUser: build.mutation({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PATCH', body }),
      transformResponse: (r) => r.data.user,
      invalidatesTags: (_r, _e, { id }) => [{ type: 'User', id }, 'Agents', 'Analytics'],
    }),
    deleteUser: build.mutation({
      query: (id) => ({ url: `/users/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'User', id: 'LIST' }, 'Agents', 'Analytics'],
    }),
  }),
});

export const {
  useGetUsersQuery,
  useGetAgentsQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
} = usersApi;
