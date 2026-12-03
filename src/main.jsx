import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { Provider } from 'react-redux';
import store from './components/store/store';
import AppToaster from './components/ui/AppToaster';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { setToken } from './components/slices/authSlice';
import { setUser } from './components/slices/profileSlice';

// Expired or invalid session: log out once and send the user to the login page.
let loggingOut = false;
axios.interceptors.response.use(undefined, (error) => {
    if (error?.response?.status === 401 && store.getState().auth.token && !loggingOut) {
        loggingOut = true;
        store.dispatch(setToken(null));
        store.dispatch(setUser(null));
        localStorage.removeItem('StockVoyager_token');
        localStorage.removeItem('StockVoyager_user');
        localStorage.removeItem('StockVoyager_tokenExpiration');
        toast.error('Your session has expired. Log in again.');
        setTimeout(() => { window.location.href = '/login'; }, 600);
    }
    return Promise.reject(error);
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
        <AppToaster />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);

// Installable app: register the service worker in production builds only (dev keeps hot reload simple).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
