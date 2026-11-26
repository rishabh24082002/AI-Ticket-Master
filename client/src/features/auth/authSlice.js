import { createSlice } from '@reduxjs/toolkit';

/**
 * The access token lives ONLY in memory (Redux) - never localStorage - so an XSS bug can't
 * steal a long-lived credential. On page load the app restores the session through the
 * httpOnly refresh cookie (see `useBootstrapSession`).
 */
const initialState = {
  user: null,
  accessToken: null,
  status: 'checking', // checking | authenticated | unauthenticated
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, { payload }) {
      state.user = payload.user;
      state.accessToken = payload.accessToken;
      state.status = 'authenticated';
    },
    updateUser(state, { payload }) {
      state.user = { ...state.user, ...payload };
    },
    loggedOut(state) {
      state.user = null;
      state.accessToken = null;
      state.status = 'unauthenticated';
    },
  },
});

export const { setCredentials, updateUser, loggedOut } = authSlice.actions;
export default authSlice.reducer;

export const selectUser = (s) => s.auth.user;
export const selectToken = (s) => s.auth.accessToken;
export const selectAuthStatus = (s) => s.auth.status;
export const selectRole = (s) => s.auth.user?.role;
