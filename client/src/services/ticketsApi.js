import { baseApi, unwrap } from './baseApi';

/** Removes empty values so URLs stay clean and cache keys stay stable. */
const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)),
  );

export const ticketsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getTickets: build.query({
      query: (params) => ({ url: '/tickets', params: cleanParams(params) }),
      transformResponse: unwrap,
      providesTags: (result) => [
        { type: 'Ticket', id: 'LIST' },
        ...(result?.items ?? []).map((t) => ({ type: 'Ticket', id: t._id })),
      ],
    }),
    getTicketStats: build.query({
      query: () => '/tickets/stats',
      transformResponse: unwrap,
      providesTags: ['Stats'],
    }),
    getTicket: build.query({
      query: (id) => `/tickets/${id}`,
      transformResponse: (r) => r.data.ticket,
      providesTags: (_r, _e, id) => [{ type: 'Ticket', id }],
    }),
    createTicket: build.mutation({
      query: (body) => ({ url: '/tickets', method: 'POST', body }),
      transformResponse: (r) => r.data.ticket,
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats', 'Analytics'],
    }),
    updateTicket: build.mutation({
      query: ({ id, ...body }) => ({ url: `/tickets/${id}`, method: 'PATCH', body }),
      transformResponse: (r) => r.data.ticket,
      // Write the server's answer straight into the detail cache (no refetch needed).
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(ticketsApi.util.upsertQueryData('getTicket', id, data));
        } catch {
          /* handled by caller */
        }
      },
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats', 'Analytics'],
    }),
    assignTicket: build.mutation({
      query: ({ id, ...body }) => ({ url: `/tickets/${id}/assign`, method: 'POST', body }),
      transformResponse: (r) => r.data.ticket,
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(ticketsApi.util.upsertQueryData('getTicket', id, data));
        } catch {
          /* handled by caller */
        }
      },
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats', 'Agents', 'Analytics'],
    }),
    rateTicket: build.mutation({
      query: ({ id, ...body }) => ({ url: `/tickets/${id}/rating`, method: 'POST', body }),
      transformResponse: (r) => r.data.ticket,
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Ticket', id }],
    }),
    deleteTicket: build.mutation({
      query: (id) => ({ url: `/tickets/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats', 'Analytics'],
    }),

    getMessages: build.query({
      query: ({ ticketId, before, limit = 50 }) => ({ url: `/tickets/${ticketId}/messages`, params: cleanParams({ before, limit }) }),
      transformResponse: unwrap,
      providesTags: (_r, _e, { ticketId }) => [{ type: 'Messages', id: ticketId }],
    }),
    sendMessage: build.mutation({
      query: ({ ticketId, ...body }) => ({ url: `/tickets/${ticketId}/messages`, method: 'POST', body }),
      transformResponse: (r) => r.data.message,
      async onQueryStarted({ ticketId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(appendMessage(ticketId, data));
        } catch {
          /* handled by caller */
        }
      },
    }),

    analyzeTicket: build.mutation({
      query: (id) => ({ url: `/tickets/${id}/ai/analyze`, method: 'POST' }),
      transformResponse: (r) => r.data.ticket,
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(ticketsApi.util.upsertQueryData('getTicket', id, data));
        } catch {
          /* handled by caller */
        }
      },
    }),
    suggestReply: build.mutation({
      query: (id) => ({ url: `/tickets/${id}/ai/suggest-reply`, method: 'POST' }),
      transformResponse: unwrap,
    }),
    getAiStatus: build.query({
      query: () => '/tickets/ai/status',
      transformResponse: unwrap,
    }),
  }),
});

/** Appends a message to the latest-page cache of a ticket, ignoring duplicates (REST + socket echo). */
export const appendMessage = (ticketId, message) =>
  ticketsApi.util.updateQueryData('getMessages', { ticketId }, (draft) => {
    if (!draft.messages.some((m) => m._id === message._id)) draft.messages.push(message);
  });

export const {
  useGetTicketsQuery,
  useGetTicketStatsQuery,
  useGetTicketQuery,
  useCreateTicketMutation,
  useUpdateTicketMutation,
  useAssignTicketMutation,
  useRateTicketMutation,
  useDeleteTicketMutation,
  useGetMessagesQuery,
  useLazyGetMessagesQuery,
  useSendMessageMutation,
  useAnalyzeTicketMutation,
  useSuggestReplyMutation,
  useGetAiStatusQuery,
} = ticketsApi;
