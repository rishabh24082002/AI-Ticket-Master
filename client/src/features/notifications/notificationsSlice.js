import { createSlice, nanoid } from '@reduxjs/toolkit';

const MAX = 30;

const slice = createSlice({
  name: 'notifications',
  initialState: { items: [] },
  reducers: {
    notificationReceived: {
      reducer(state, { payload }) {
        state.items.unshift(payload);
        state.items.length = Math.min(state.items.length, MAX);
      },
      prepare: (n) => ({ payload: { id: nanoid(), read: false, ...n } }),
    },
    allRead(state) {
      state.items.forEach((n) => {
        n.read = true;
      });
    },
    cleared(state) {
      state.items = [];
    },
  },
});

export const { notificationReceived, allRead, cleared } = slice.actions;
export default slice.reducer;

export const selectNotifications = (s) => s.notifications.items;
export const selectUnreadCount = (s) => s.notifications.items.filter((n) => !n.read).length;
