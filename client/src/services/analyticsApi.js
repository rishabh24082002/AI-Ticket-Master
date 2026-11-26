import { baseApi, unwrap } from './baseApi';

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getOverview: build.query({
      query: (days = 30) => ({ url: '/analytics/overview', params: { days } }),
      transformResponse: unwrap,
      providesTags: ['Analytics'],
    }),
  }),
});

export const { useGetOverviewQuery } = analyticsApi;
