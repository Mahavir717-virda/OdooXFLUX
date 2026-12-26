// Central flag to switch between dummy/mock data and real backend APIs.
// Set VITE_USE_MOCK_DATA=true in frontend/.env to use mock data.
// Set VITE_USE_MOCK_DATA=false in frontend/.env to call the real backend API.
// Remember to restart the Vite dev server after changing .env values.
export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK_DATA === 'true';
