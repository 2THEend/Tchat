import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource-variable/inter';
import App from './App.tsx';
import './index.css';
import { initTheme } from './domains/theme/themeService';

initTheme();

// Keep CSS viewport variables synced to the visual viewport so mobile keyboards
// shrink the chat area cleanly instead of pushing headers off the top of the screen.
const syncVisualViewport = () => {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) {
    root.style.setProperty('--app-vh', `${window.innerHeight}px`);
    root.style.setProperty('--app-vtop', '0px');
    return;
  }
  root.style.setProperty('--app-vh', `${Math.round(vv.height)}px`);
  root.style.setProperty('--app-vtop', `${Math.max(0, Math.round(vv.offsetTop))}px`);
  if (window.innerWidth < 640 && vv.height < window.innerHeight - 100 && window.scrollY !== 0) {
    window.scrollTo(0, 0);
  }
};

syncVisualViewport();
window.visualViewport?.addEventListener('resize', syncVisualViewport);
window.visualViewport?.addEventListener('scroll', syncVisualViewport);
window.addEventListener('resize', syncVisualViewport);

// Prevent default browser long-press / right-click menus on avatars and photos
document.addEventListener('contextmenu', (event) => {
  if (event.target instanceof HTMLImageElement) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
