import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { fitToScreen } from './services/fitToScreen';

// iPhones ignore user-scalable=no, so pinch zoom has to be stopped here.
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('contextmenu', (event) => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
});

const root = document.getElementById('root')!;
fitToScreen(root);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
