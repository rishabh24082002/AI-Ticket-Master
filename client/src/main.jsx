import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'react-hot-toast';
import { store } from './app/store';
import { SocketProvider } from './socket/SocketProvider';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Provider store={store}>
        <BrowserRouter>
          <SocketProvider>
            <App />
            <Toaster
              position="top-right"
              toastOptions={{ duration: 4000, style: { fontSize: '14px', whiteSpace: 'pre-line' } }}
            />
          </SocketProvider>
        </BrowserRouter>
      </Provider>
    </ErrorBoundary>
  </StrictMode>,
);
