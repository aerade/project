/**
 * Simple SPA Router
 */
export const ROUTES = {
  HOME: '/',
  DASHBOARD: '/dashboard',
  EVENTS: '/events',
  RATING: '/rating',
  PROFILE: '/profile',
  ADMIN: '/admin',
  ORGANIZER: '/organizer',
  LOGIN: '/login',
  SIGNUP: '/signup'
};

const routeHandlers = new Map();

export function onRoute(path, handler) {
  routeHandlers.set(path, handler);
}

export function navigate(path) {
  window.history.pushState({}, '', path);
  handleRoute();
}

function handleRoute() {
  const path = window.location.pathname;
  const handler = routeHandlers.get(path) || routeHandlers.get('/');
  if (handler) {
    handler();
  }
}

window.addEventListener('popstate', handleRoute);

export function initRouter() {
  handleRoute();
  
  // Intercept all clicks on links
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-link]');
    if (link) {
      e.preventDefault();
      navigate(link.getAttribute('href'));
    }
  });
}
