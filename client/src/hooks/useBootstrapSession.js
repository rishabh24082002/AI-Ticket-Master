import { useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { refreshSession } from '../services/baseApi';

/** On first load, silently restores the session from the httpOnly refresh cookie. */
export function useBootstrapSession() {
  const dispatch = useDispatch();
  const store = useStore();

  useEffect(() => {
    if (store.getState().auth.status !== 'checking') return;
    refreshSession({
      dispatch,
      getState: store.getState,
      signal: new AbortController().signal,
      endpoint: 'bootstrap',
      type: 'mutation',
    });
  }, [dispatch, store]);
}
