import { createSlice } from '@reduxjs/toolkit';

const slice = createSlice({
  name: 'presence',
  initialState: { connected: false, onlineStaff: [] },
  reducers: {
    connectionChanged(state, { payload }) {
      state.connected = payload;
    },
    onlineStaffChanged(state, { payload }) {
      state.onlineStaff = payload;
    },
  },
});

export const { connectionChanged, onlineStaffChanged } = slice.actions;
export default slice.reducer;

export const selectConnected = (s) => s.presence.connected;
export const selectOnlineStaff = (s) => s.presence.onlineStaff;
