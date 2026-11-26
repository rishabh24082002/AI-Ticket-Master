import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import authReducer from '../features/auth/authSlice';
import notificationsReducer from '../features/notifications/notificationsSlice';
import presenceReducer from '../features/presence/presenceSlice';
import { baseApi } from '../services/baseApi';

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
  setupListeners(store.dispatch);
  return store;
}

export const store = makeStore();
