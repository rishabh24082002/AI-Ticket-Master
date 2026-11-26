import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import authReducer from '../features/auth/authSlice';
import notificationsReducer from '../features/notifications/notificationsSlice';
import presenceReducer from '../features/presence/presenceSlice';
import { baseApi } from '../services/baseApi';

/**
 * State management strategy:
 *  - Server state (tickets, users, analytics) -> RTK Query cache (dedup, caching, tag invalidation)
 *  - Client/session state (auth, notifications, socket presence) -> small Redux slices
 *  - Ephemeral UI state (form inputs, open modals) -> component state
 */
const rootReducer = combineReducers({
  auth: authReducer,
  notifications: notificationsReducer,
  presence: presenceReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});

export function makeStore(preloadedState) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  setupListeners(store.dispatch); // refetchOnFocus / refetchOnReconnect support
  return store;
}

export const store = makeStore();
