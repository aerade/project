import './style.css';
import { mockData, RUSSIAN_CITIES, getEvents, saveEvents, getNotifications, addNotification, getSettings, saveSettings, trackView, getViews, getAchievements, addAchievement, deleteAchievement, getOrgReports, addOrgReport, deleteOrgReport, getOrganizerReviews, addOrganizerReview, deleteOrganizerReview } from './data.js';
import { calculateRating, verifyParticipation, exportToPDF } from './utils.js';
import { initRouter, onRoute, navigate, ROUTES } from './router.js';
import { getCurrentUser, login, logout, signup, isAuthenticated, hasRole, ROLES, getPendingOrganizers, approveOrganizer, rejectOrganizer, getEventParticipants, getDBUsers, saveDBUsers, verifyParticipant } from './auth.js';

const app = document.getElementById('app');
const header = document.getElementById('main-header');
const content = document.getElementById('content');
const nav = document.getElementById('bottom-nav');

// --- Initialization ---

function init() {
  const currentPath = window.location.pathname;
  if (!isAuthenticated() && !['/login', '/signup'].includes(currentPath)) {
    navigate(ROUTES.LOGIN);
    return;
  }

  renderHeader();
  renderNav();
  initPages();
  initRouter();

  // Real-time notification updates
  window.addEventListener('mp_notifications_updated', () => renderHeader());
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.startsWith('mp_notifs_')) renderHeader();
    if (e.key === 'mp_user_session') renderHeader();
  });
}

function updateNav() {
  const path = window.location.pathname;
  document.querySelectorAll('.nav-item').forEach(el => {
    const href = el.getAttribute('href');
    el.classList.toggle('active', href === path);
  });
  renderNav();
}

// Ensure global functions are available for inline HTML listeners
window.showModal = showModal;
window.cancelEvent = (id) => {
  showConfirmModal('Вы уверены, что хотите отменить заявку?', () => {
     let user = getCurrentUser();
     if(user && user.eventsRegistered) {
         user.eventsRegistered = user.eventsRegistered.filter(evId => String(evId) !== String(id));
         localStorage.setItem('mp_user_session', JSON.stringify(user));
         renderProfile();
     } else {
         let el = document.getElementById('ev-'+id);
         if (el) el.style.display = 'none';
     }
  });
};
window.deleteEvent = (id) => {
  showConfirmModal('Удалить мероприятие?', () => {
     let events = getEvents();
     events = events.filter(e => e.id !== id);
     saveEvents(events);
     renderOrganizerPage();
  });
};
window.viewParticipants = (id) => {
  showModal('participants', id);
};
window.viewStats = (id, title) => {
  showModal('eventStats', { id, title });
};
window.approveEvent = (id) => {
  let events = getEvents();
  let ev = events.find(e => e.id === id);
  if(ev) {
     ev.status = 'approved';
     saveEvents(events);
     if (ev.organizerId) {
       addNotification(ev.organizerId, `Ваше мероприятие "${ev.title}" одобрено модератором!`, 'system');
     }
     renderAdmin();
  }
};
window.rejectEvent = (id) => {
  let events = getEvents();
  let ev = events.find(e => e.id === id);
  if(ev) {
     ev.status = 'rejected';
     saveEvents(events);
     if (ev.organizerId) {
       addNotification(ev.organizerId, `Мероприятие "${ev.title}" отклонено модератором.`, 'system');
     }
     renderAdmin();
  }
};
window.approveOrganizerHandler = (id) => {
  if (approveOrganizer(id)) {
    addNotification(id, 'Ваша заявка на статус Организатора одобрена! Пожалуйста, перезайдите в аккаунт.', 'system');
    renderAdmin();
  }
};
window.rejectOrganizerHandler = (id) => {
  if (rejectOrganizer(id)) {
    addNotification(id, 'Ваша заявка на статус Организатора отклонена.', 'system');
    renderAdmin();
  }
};
window.clearNotifications = (userId) => {
  localStorage.setItem('mp_notifs_' + userId, JSON.stringify([]));
  window.dispatchEvent(new Event('mp_notifications_updated'));
};

window.confirmAttendance = (userId, eventId) => {
  const ev = getEvents().find(e => e.id === eventId);
  if (!ev) return;
  const weight = getSettings().weights[ev.category] || 1.0;
  const finalPoints = Math.round(Math.min(ev.points, 500) * Math.min(ev.complexity || 1.0, 2.0) * weight);
  
  verifyParticipant(userId, eventId, finalPoints);
  addNotification(userId, `Ваше участие в "${ev.title}" подтверждено! Получено ${finalPoints} баллов.`, 'success');
  
  showModal('participants', eventId);
};

window.updateWeight = (category, value) => {
  const settings = getSettings();
  settings.weights[category] = parseFloat(value);
  saveSettings(settings);
  addNotification(getCurrentUser().id, `Коэффициент для "${category}" изменен на ${value}`, 'system');
};

window.finishEvent = (eventId) => {
  showModal('finishEvent', eventId);
};

window.addUserAchievement = () => {
  showModal('addAchievement');
};

window.viewOrganizer = (id) => {
  showModal('organizerProfile', id);
};

function initPages() {
  // Track real-time activity
  const cUser = getCurrentUser();
  if (cUser) {
    localStorage.setItem('mp_lastseen_' + cUser.id, Date.now().toString());
  }

  onRoute(ROUTES.HOME, () => { renderDashboard(); updateNav(); });
  onRoute(ROUTES.DASHBOARD, () => { renderDashboard(); updateNav(); });
  onRoute(ROUTES.EVENTS, () => { renderEvents(); updateNav(); });
  onRoute(ROUTES.RATING, () => { renderRating(); updateNav(); });
  onRoute(ROUTES.PROFILE, () => { renderProfile(); updateNav(); });
  onRoute(ROUTES.ADMIN, () => {
    if (hasRole([ROLES.OBSERVER, ROLES.ADMIN])) {
      renderAdmin();
    } else {
      navigate(ROUTES.DASHBOARD);
      return;
    }
    updateNav();
  });
  onRoute(ROUTES.ORGANIZER, () => {
    if (hasRole([ROLES.ORGANIZER, ROLES.ADMIN])) {
      renderOrganizerPage();
    } else {
      navigate(ROUTES.DASHBOARD);
      return;
    }
    updateNav();
  });
  onRoute(ROUTES.LOGIN, () => renderLogin());
  onRoute(ROUTES.SIGNUP, () => renderSignup());
}

// --- Common UI Components ---

function renderHeader() {
  const user = getCurrentUser();
  if (!user) {
    header.style.display = 'none';
    return;
  }
  header.style.display = 'flex';
  header.innerHTML = `
    <div style="display: flex; align-items: center; gap: 12px; cursor: pointer;" id="logo-header">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 0 10px var(--primary-glow));">
        <defs>
          <linearGradient id="gradient-bolt-header" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#3b82f6" />
          </linearGradient>
        </defs>
        <path d="M13 2.5L3 14H11.5L10 21.5L20 10H11.5L13 2.5Z" fill="url(#gradient-bolt-header)" />
      </svg>
      <div class="hide-mobile">
        <h1 style="font-size: 16px; margin: 0; font-family: var(--font-display);">Молодёжный Парламент</h1>
        <p style="font-size: 10px; color: var(--text-dim); margin: 0; text-transform: uppercase; letter-spacing: 0.1em;">Платформа Рейтинга</p>
      </div>
    </div>
    
    <div style="display: flex; align-items: center; gap: 12px;">
      <!-- Notifications -->
      <div class="notification-bell" id="notif-btn">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
        ${getNotifications(user.id).length > 0 ? '<div class="notification-badge"></div>' : ''}
        <div class="notifications-panel" id="notif-panel" style="background: rgba(15, 15, 25, 0.98); border: 1px solid var(--border); box-shadow: 0 10px 40px rgba(0,0,0,0.5); width: 320px; overflow: hidden; display: none; flex-direction: column;">
          <div class="flex-between" style="margin-bottom: 16px; border-bottom: 1px solid var(--border); padding-bottom: 12px;">
            <h4 style="font-size: 14px;">Уведомления</h4>
            ${getNotifications(user.id).length > 0 ? `<button onclick="clearNotifications('${user.id}')" style="background: none; border: none; color: var(--primary); font-size: 10px; cursor: pointer; text-transform: uppercase; font-weight: bold;">Очистить</button>` : ''}
          </div>
          <div style="display: flex; flex-direction: column; gap: 12px; max-height: 420px; overflow-y: auto;" class="custom-scroll">
            ${getNotifications(user.id).length > 0 
              ? getNotifications(user.id).map(n => `
                <div style="font-size: 12px; padding: 12px; border-radius: 12px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.08); position: relative;">
                  <div style="color: var(--text-main); margin-bottom: 4px; line-height: 1.4;">${n.text}</div>
                  <div style="color: var(--text-dim); font-size: 10px; display: flex; align-items: center; gap: 4px;">
                    <span style="width: 4px; height: 4px; border-radius: 50%; background: ${n.type === 'points' ? '#10b981' : (n.type === 'event' ? '#3b82f6' : '#6366f1')};"></span>
                    ${n.date}
                  </div>
                </div>
              `).reverse().join('')
              : '<div style="text-align: center; color: var(--text-dim); font-size: 12px; padding: 20px 0;">У вас пока нет новых уведомлений</div>'
            }
          </div>
        </div>
      </div>

      <div class="glass" style="padding: 6px 14px; border-radius: 20px; font-size: 14px; display: flex; align-items: center; gap: 8px; font-weight: 600;">
        <span style="color: var(--accent);">★</span> ${user.points}
      </div>

      <div style="position: relative; display: flex; align-items: center; gap: 8px;">
        <img src="${user.avatar}" id="header-avatar" style="width: 42px; height: 42px; border-radius: 50%; border: 2px solid var(--primary); cursor: pointer; transition: 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
        <button id="btn-logout" class="btn glass" style="padding: 8px; border-radius: 50%; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border: 1px solid rgba(255,255,255,0.1);" title="Выйти">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff4d4d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
        </button>
      </div>
    </div>
  `;

  document.getElementById('logo-header').onclick = () => navigate(ROUTES.HOME);
  document.getElementById('header-avatar').onclick = () => navigate(ROUTES.PROFILE);
  document.getElementById('btn-logout').onclick = (e) => {
    e.stopPropagation();
    logout();
    navigate(ROUTES.LOGIN);
    window.location.reload();
  };

  const notifBtn = document.getElementById('notif-btn');
  const notifPanel = document.getElementById('notif-panel');
  if (notifBtn && notifPanel) {
    notifBtn.onclick = (e) => {
      e.stopPropagation();
      notifPanel.style.display = (notifPanel.style.display === 'flex') ? 'none' : 'flex';
    };
    notifPanel.onclick = (e) => e.stopPropagation();
  }
}

// Global click to close panels
document.addEventListener('click', () => {
  const panel = document.getElementById('notif-panel');
  if (panel) panel.style.display = 'none';
});

function renderNav() {
  const user = getCurrentUser();
  if (!user) {
    nav.style.display = 'none';
    return;
  }
  nav.style.display = 'flex';
  
  const currentPath = window.location.pathname;
  const navItems = [
    { id: 'dashboard', label: 'Обзор', path: ROUTES.DASHBOARD, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>` },
    { id: 'events', label: 'События', path: ROUTES.EVENTS, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>` },
    { id: 'rating', label: 'Рейтинг', path: ROUTES.RATING, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>` },
    { id: 'profile', label: 'Профиль', path: ROUTES.PROFILE, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>` }
  ];

  if (hasRole([ROLES.ADMIN, ROLES.OBSERVER]) && user.email !== 'admin@mp.ru') {
    navItems.push({ id: 'admin', label: 'HR', path: ROUTES.ADMIN, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>` });
  }
  if ((hasRole([ROLES.ORGANIZER]) || (user.email === 'admin@mp.ru')) && user.email !== 'owner@mp.ru') {
    navItems.push({ id: 'org', label: 'Кабинет', path: ROUTES.ORGANIZER, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>` });
  }

  nav.className = 'glass-premium';
  nav.innerHTML = navItems.map(item => `
    <a href="${item.path}" data-link class="nav-item ${currentPath === item.path ? 'active' : ''}">
      ${item.icon}
      <span>${item.label}</span>
    </a>
  `).join('');
}

// --- Pages ---

function renderDashboard() {
  const user = getCurrentUser();
  const totalPoints = user.points === '-' ? 0 : (user.points || 0);
  const level = Math.floor(totalPoints / 500) + 1;
  const nextLevelPoints = level * 500;
  const progress = ((totalPoints % 500) / 500) * 100;

  // Chart Data (Mocking growth over last 6 months)
  const months = ['Окт', 'Ноя', 'Дек', 'Янв', 'Фев', 'Мар'];
  const values = [0, 150, 400, 450, 800, totalPoints];
  const max = Math.max(...values, 1200);
  const chartPoints = values.map((v, i) => `${i * 60},${100 - (v / max * 100)}`).join(' ');

  content.innerHTML = `
    <div class="animate-fade">
      <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 32px; margin-bottom: 32px;">
        <div class="card glass-premium" style="padding: 32px;">
          <div style="display: flex; gap: 24px; align-items: center; margin-bottom: 32px;">
            <div style="position: relative;">
               <img src="${user.avatar}" style="width: 80px; height: 80px; border-radius: 50%; border: 3px solid var(--primary); box-shadow: 0 0 20px var(--primary-glow);">
               <div style="position: absolute; bottom: -5px; right: -5px; background: var(--secondary); color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 900; border: 2px solid var(--bg-dark);">${level}</div>
            </div>
            <div>
              <h2 style="font-size: 28px; margin-bottom: 4px; font-family: var(--font-display);">${user.name}</h2>
              <p style="color: var(--text-dim); font-size: 14px;">${user.city} • ${user.direction}</p>
            </div>
          </div>
          
          <div style="margin-bottom: 8px; display: flex; justify-content: space-between; font-size: 12px; font-weight: bold;">
            <span>Уровень ${level}</span>
            <span style="color: var(--text-dim);">${totalPoints} / ${nextLevelPoints} XP</span>
          </div>
          <div style="height: 8px; background: rgba(255,255,255,0.05); border-radius: 4px; overflow: hidden;">
            <div style="width: ${progress}%; height: 100%; background: linear-gradient(to right, var(--primary), var(--secondary)); box-shadow: 0 0 10px var(--primary-glow); transition: 1s;"></div>
          </div>
        </div>

        <div class="card glass" style="padding: 24px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center;">
          <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 8px;">Текущий рейтинг</div>
          <div style="font-size: 48px; font-weight: 900; color: var(--accent); text-shadow: 0 0 20px rgba(34, 211, 238, 0.3); line-height: 1;">#${user.rank || '-'}</div>
          <div style="font-size: 12px; color: var(--text-muted); margin-top: 12px;">Топ-100 платформы</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 32px;">
        <div class="card glass" style="padding: 24px;">
          <h3 style="font-size: 18px; margin-bottom: 24px; font-family: var(--font-display); display: flex; justify-content: space-between;">
             График активности
             <span style="font-size: 10px; color: var(--text-dim); font-weight: normal; margin-top: 6px;">Рост рейтинга (6 мес.)</span>
          </h3>
          <div style="height: 150px; position: relative; margin-top: 10px;">
             <svg viewBox="0 0 300 100" preserveAspectRatio="none" style="width: 100%; height: 100%; overflow: visible;">
                <defs>
                  <linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:var(--primary);stop-opacity:0.2" />
                    <stop offset="100%" style="stop-color:var(--primary);stop-opacity:0" />
                  </linearGradient>
                </defs>
                <path d="M 0,100 L ${chartPoints} L 300,100 Z" fill="url(#grad)" />
                <polyline points="${chartPoints}" fill="none" stroke="var(--primary)" stroke-width="2" vector-effect="non-scaling-stroke" />
                ${values.map((v, i) => `<circle cx="${i * 60}" cy="${100 - (v / max * 100)}" r="4" fill="var(--bg-dark)" stroke="var(--primary)" stroke-width="2" />`).join('')}
             </svg>
             <div style="display: flex; justify-content: space-between; margin-top: 12px;">
                ${months.map(m => `<span style="font-size: 10px; color: var(--text-muted);">${m}</span>`).join('')}
             </div>
          </div>
        </div>

        <div class="card glass" style="padding: 24px;">
          <h3 style="font-size: 18px; margin-bottom: 24px; font-family: var(--font-display);">Рекомендуемые события</h3>
          <div style="display: flex; flex-direction: column; gap: 16px;">
            ${getEvents().filter(e => !e.finished).slice(0, 2).map(e => `
              <div style="display: flex; gap: 16px; align-items: center; padding: 12px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05);">
                <img src="${e.image}" style="width: 50px; height: 50px; border-radius: 8px; object-fit: cover;">
                <div style="flex: 1;">
                   <div style="font-size: 14px; font-weight: 700; margin-bottom: 2px;">${e.title}</div>
                   <div style="font-size: 12px; color: var(--accent);">${e.date}</div>
                </div>
                <button class="btn glass" style="padding: 6px 12px; font-size: 10px;" onclick="navigate(ROUTES.EVENTS)">Обзор</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div style="margin-top: 40px;">
        <div class="flex-between" style="margin-bottom: 24px;">
          <h3 style="font-size: 22px; font-family: var(--font-display);">Ближайшие мероприятия</h3>
          <a href="${ROUTES.EVENTS}" data-link style="color: var(--primary); font-size: 14px; font-weight: 600; text-decoration: none;">Смотреть все →</a>
        </div>
        <div id="dashboard-events" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px;">
           ${getEvents().filter(e => !e.finished).sort((a,b) => new Date(a.date) - new Date(b.date)).slice(0, 2).map(event => renderEventCard(event)).join('')}
        </div>
      </div>
    </div>
  `;
  attachEventHandlers(content);
}

function renderEvents() {
  content.innerHTML = `
    <div class="animate-fade">
      <div class="flex-between" style="margin-bottom: 32px; align-items: flex-end;">
        <div>
          <h2 style="font-size: 32px; margin-bottom: 8px; font-family: var(--font-display);">Мероприятия</h2>
          <p style="color: var(--text-muted);">Развивай навыки и повышай свой рейтинг.</p>
        </div>
        <div class="glass" style="padding: 6px; border-radius: 16px; display: flex; gap: 8px; overflow-x: auto; max-width: 100%;">
          <button class="btn btn-filter active" data-filter="Все">Все (${getEvents().filter(e => !e.finished).length})</button>
          <button class="btn btn-filter" data-filter="IT">IT (${getEvents().filter(e => e.category === 'IT' && !e.finished).length})</button>
          <button class="btn btn-filter" data-filter="Медиа">Медиа (${getEvents().filter(e => e.category === 'Медиа' && !e.finished).length})</button>
          <button class="btn btn-filter" data-filter="Социальное проектирование">Соц (${getEvents().filter(e => e.category === 'Социальное проектирование' && !e.finished).length})</button>
          <button class="btn btn-filter" data-filter="Управление">Упр (${getEvents().filter(e => e.category === 'Управление' && !e.finished).length})</button>
          <button class="btn btn-filter" data-filter="Экология">Эко (${getEvents().filter(e => e.category === 'Экология' && !e.finished).length})</button>
        </div>
      </div>
      
      <div id="events-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 32px;">
        ${getEvents().filter(e => !e.finished).map(event => renderEventCard(event)).join('')}
      </div>
    </div>
  `;

  content.querySelectorAll('[data-filter]').forEach(btn => {
    btn.onclick = () => {
      content.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      const grid = document.getElementById('events-grid');
      let filtered = getEvents();
      if (filter !== 'Все') {
          filtered = filtered.filter(e => e.category === filter && !e.finished);
      } else {
          filtered = filtered.filter(e => !e.finished);
      }
      grid.innerHTML = filtered.length > 0 
        ? filtered.map(e => renderEventCard(e)).join('')
        : `<div style="grid-column: 1/-1; text-align: center; padding: 60px; color: var(--text-dim);">Мероприятий не найдено</div>`;
      attachEventHandlers(grid);
    };
  });

  attachEventHandlers(content);
}

function renderEventCard(event) {
  trackView(event.id);
  const user = getCurrentUser();
  const isStaff = user && (user.role === ROLES.ADMIN || user.role === ROLES.ORGANIZER || user.role === 'pending_organizer');
  const alreadyRegistered = user && user.eventsRegistered && user.eventsRegistered.includes(event.id);
  const btnHtml = event.finished
    ? `<span style="font-size: 12px; color: var(--accent); font-weight: 700;">Завершено</span>`
    : isStaff 
      ? `<button class="btn glass" disabled style="padding: 8px 16px; font-size: 12px; opacity: 0.5; cursor: not-allowed;">Служебный аккаунт</button>`
      : alreadyRegistered
        ? `<button class="btn glass" disabled style="padding: 8px 16px; font-size: 12px;">Заявка отправлена</button>`
        : `<button class="btn btn-primary btn-participate" data-id="${event.id}" data-title="${event.title}" data-org-id="${event.organizerId || ''}" style="padding: 8px 16px; font-size: 12px;">Участвовать</button>`;
  return `
    <div class="card glass-premium event-card animate-fade" data-category="${event.category}" style="padding: 0; overflow: hidden; border: 1px solid rgba(255,255,255,0.08);">
      <div style="position: relative; height: 180px; background: var(--bg-card);">
        <img src="${event.image}" style="width: 100%; height: 100%; object-fit: cover; transition: 0.5s;">
        <div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: linear-gradient(to bottom, transparent 40%, rgba(7, 8, 15, 0.95));"></div>
        <div style="position: absolute; top: 12px; right: 12px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end;">
          <div style="background: var(--primary); color: white; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: bold; box-shadow: 0 4px 12px var(--primary-glow);">
            +${Math.min(event.points, 500)} баллов
          </div>
          <div style="background: rgba(0,0,0,0.5); backdrop-filter: blur(4px); color: var(--accent); padding: 4px 10px; border-radius: 20px; font-size: 10px; font-weight: 800; border: 1px solid rgba(255,255,255,0.1);">
            x${(event.complexity || 1.0).toFixed(1)} сложность
          </div>
        </div>
      </div>
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 12px; align-items: center;">
          <span style="font-size: 9px; color: var(--accent); background: rgba(34, 211, 238, 0.1); padding: 3px 10px; border-radius: 20px; font-weight: 700; text-transform: uppercase;">${event.category}</span>
          <span style="font-size: 11px; color: var(--text-dim); display: flex; align-items: center; gap: 4px;">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
            ${event.date}
          </span>
        </div>
        <h3 style="margin-bottom: 8px; font-size: 20px; line-height: 1.3; height: 52px; overflow: hidden; font-family: var(--font-display);">${event.title}</h3>
        
        <div style="display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; min-height: 24px;">
          ${(event.bonuses || []).map(b => `<span style="font-size: 10px; color: var(--secondary); background: rgba(168, 85, 247, 0.1); padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(168, 85, 247, 0.1);">🎁 ${b}</span>`).join('')}
        </div>

        <p style="font-size: 14px; color: var(--text-muted); margin-bottom: 24px; line-height: 1.6; height: 64px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;">${event.description}</p>
        
        <div style="border-top: 1px solid rgba(255,255,255,0.05); padding-top: 16px; display: flex; justify-content: space-between; align-items: center;">
           <div style="display: flex; align-items: center; gap: 8px;">
             <span style="font-size: 12px; color: var(--text-dim);">Орг:</span>
             <span onclick="viewOrganizer('${event.organizerId || 'o1'}')" style="font-size: 12px; color: var(--primary); font-weight: bold; cursor: pointer; text-decoration: underline;">${event.organizer}</span>
           </div>
           ${btnHtml}
        </div>
      </div>
    </div>
  `;
}

function renderRating() {
  content.innerHTML = `
    <div class="animate-fade">
      <div style="margin-bottom: 32px;">
        <h2 style="font-size: 32px; margin-bottom: 8px; font-family: var(--font-display);">Рейтинг талантов</h2>
        <p style="color: var(--text-muted);">Лучшие из лучших в системе кадрового резерва.</p>
      </div>

      <div style="display: flex; gap: 8px; margin-bottom: 24px; overflow-x: auto; padding-bottom: 8px;">
        <button class="btn btn-filter active" id="btn-top-all" data-top-filter="Все" style="white-space: nowrap;">Общий топ</button>
        <button class="btn btn-filter" data-top-filter="IT" style="white-space: nowrap;">IT</button>
        <button class="btn btn-filter" data-top-filter="Медиа" style="white-space: nowrap;">Медиа</button>
        <button class="btn btn-filter" data-top-filter="Управление" style="white-space: nowrap;">Управление</button>
        <button class="btn btn-filter" data-top-filter="Экология" style="white-space: nowrap;">Экология</button>
        <button class="btn btn-filter" data-top-filter="Социальное проектирование" style="white-space: nowrap;">Спец. проекты</button>
      </div>

      <div class="card glass-premium" style="padding: 0; overflow: hidden; border: 1px solid rgba(255,255,255,0.08);">
        <div style="padding: 24px 32px; background: rgba(255,255,255,0.02); display: flex; justify-content: space-between; border-bottom: 1px solid var(--border);">
          <span style="font-size: 11px; font-weight: bold; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.15em;">Участник</span>
          <div style="display: flex; gap: 40px;">
            <span class="hide-mobile" style="font-size: 11px; font-weight: bold; color: var(--text-dim); width: 120px; text-transform: uppercase;">Специализация</span>
            <span style="font-size: 11px; font-weight: bold; color: var(--text-dim); width: 80px; text-align: right; text-transform: uppercase;">Рейтинг</span>
          </div>
        </div>
        <div id="leaderboard-list">
          <!-- Will be rendered dynamically -->
        </div>
      </div>
    </div>
  `;

  const renderList = (filter) => {
    const list = document.getElementById('leaderboard-list');
    const dbUsers = getDBUsers().filter(u => u.role === ROLES.PARTICIPANT);
    // Combine real users with mock data, filtering out any overlaps or non-scoring roles
    let combined = [...dbUsers, ...mockData.leaderboard];
    
    let filtered = combined;
    if (filter !== 'Все') {
      filtered = filtered.filter(u => u.direction === filter || u.direction === 'Спец. проекты' && filter === 'Социальное проектирование');
    }
    // Sort by points desc
    filtered = filtered.sort((a, b) => b.points - a.points);
    // Limit to 100 for performance
    filtered = filtered.slice(0, 100);
    
    list.innerHTML = filtered.map((u, index) => `
      <div style="padding: 20px 32px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.03); cursor: pointer;" onclick='showModal("userProfile", ${JSON.stringify(u).replace(/'/g, "&#39;")})'>
        <div style="display: flex; align-items: center; gap: 24px;">
          <span style="width: 32px; font-family: var(--font-display); font-size: 18px; font-weight: 800; color: ${index < 3 && filter === 'Все' ? 'var(--accent)' : 'var(--text-dim)'};">${index + 1}</span>
          <div style="display: flex; align-items: center; gap: 16px;">
            <img src="${u.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + u.name}" style="width: 40px; height: 40px; border-radius: 50%; background: var(--border);">
            <div>
              <div style="font-size: 15px; font-weight: 600;">${u.name}</div>
              <div style="font-size: 12px; color: var(--text-muted);">${u.city}</div>
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 40px; align-items: center;">
          <span class="hide-mobile" style="font-size: 13px; color: var(--text-muted); width: 120px;">${u.direction}</span>
          <span style="font-size: 16px; font-weight: 800; color: var(--primary); width: 80px; text-align: right;">${u.points}</span>
        </div>
      </div>
    `).join('');
  };

  renderList('Все');

  content.querySelectorAll('[data-top-filter]').forEach(btn => {
    btn.onclick = () => {
      content.querySelectorAll('[data-top-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderList(btn.dataset.topFilter);
    };
  });
}

function renderProfile() {
  const user = getCurrentUser();
  const allEvents = getEvents();
  const participatedList = allEvents.filter(e => (user.eventsParticipated || []).includes(e.id));

  content.innerHTML = `
    <div class="animate-fade" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 40px;">
      <div>
        <div class="card glass-premium" style="text-align: center; margin-bottom: 32px; border: 1px solid var(--primary-glow);">
          <div style="position: relative; width: 130px; height: 130px; margin: 0 auto 24px;">
            <img src="${user.avatar}" id="profile-avatar-img" style="width: 100%; height: 100%; border-radius: 50%; border: 4px solid var(--primary); background: var(--bg-card);">
            <button class="btn glass" id="btn-change-avatar" style="position: absolute; bottom: 4px; right: 4px; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; padding: 0;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
          </div>
          <h2 style="margin-bottom: 8px; font-family: var(--font-display);">${user.name}</h2>
          <p style="color: var(--text-dim); font-size: 14px; margin-bottom: 24px;">${user.city} • ${user.direction}</p>
          
          <button class="btn" id="btn-edit-profile" style="width: 100%; justify-content: center; margin-bottom: 12px;">Редактировать профиль</button>

          ${user.role === 'pending_organizer' ? `<div style="padding: 12px; margin-bottom: 24px; border-radius: 12px; background: rgba(34, 211, 238, 0.1); border: 1px solid var(--accent);"><div style="color: var(--accent); font-weight: 600; font-size: 13px;">Заявка на организатора на рассмотрении.</div><div style="font-size: 11px; color: var(--text-dim); margin-top: 4px;">Пройдите базовые курсы, чтобы ускорить процесс.</div></div>` : ''}

          <div style="display: flex; justify-content: space-around; border-top: 1px solid var(--border); padding-top: 24px;">
            <div>
              <div style="font-size: 22px; font-weight: 800; color: var(--primary);">${user.points || 0}</div>
              <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Баллы</div>
            </div>
            <div style="width: 1px; background: var(--border);"></div>
            <div>
              <div style="font-size: 22px; font-weight: 800; color: var(--secondary);">${user.rank}</div>
              <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Место</div>
            </div>
          </div>
        </div>

        <div class="card glass">
            <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em;">Личные достижения</h4>
          <div style="display: flex; flex-direction: column; gap: 12px;">
            ${getAchievements(user.id).length > 0 ? getAchievements(user.id).map(a => `
              <div style="padding: 12px; border-radius: 12px; background: rgba(255,255,255,0.03); display: flex; justify-content: space-between; align-items: center; gap: 12px;">
                <div style="display: flex; align-items: center; gap: 12px;">
                  <span style="font-size: 20px;">🏆</span>
                  <div>
                    <div style="font-size: 13px; font-weight: 600;">${a.title}</div>
                    <div style="font-size: 10px; color: var(--text-dim);">${a.event || ''} • ${a.date}</div>
                  </div>
                </div>
                <button class="btn glass" onclick="deleteAchievement('${a.id}')" style="padding: 6px; color: #ff4d4d;" title="Удалить">✕</button>
              </div>
            `).join('') : '<div style="text-align: center; color: var(--text-dim); padding: 16px; font-size: 12px;">Нет достижений. Победите в мероприятии, чтобы добавить!</div>'}
          </div>
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 32px;">
        <div class="card glass-premium">
          <h3 style="font-size: 20px; margin-bottom: 24px; font-family: var(--font-display);">Аналитика роста</h3>
          <div style="background: rgba(34, 211, 238, 0.05); padding: 24px; border-radius: 16px; border-left: 4px solid var(--accent);">
            ${(() => {
              const participated = participatedList.length;
              const registered = (user.eventsRegistered || []).length;
              const pts = typeof user.points === 'number' ? user.points : 0;
              const avgCity = Math.round(mockData.leaderboard.filter(u => u.city === user.city).reduce((s,u) => s + u.points, 0) / Math.max(1, mockData.leaderboard.filter(u => u.city === user.city).length));
              const pctAbove = avgCity > 0 ? Math.round(((pts - avgCity) / avgCity) * 100) : 0;
              const toNextLevel = Math.max(0, 1500 - pts);
              return `
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
                  <div class="glass" style="padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 22px; font-weight: 800; color: var(--primary);">${participated}</div>
                    <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Событий пройдено</div>
                  </div>
                  <div class="glass" style="padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 22px; font-weight: 800; color: var(--accent);">${registered}</div>
                    <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Активных заявок</div>
                  </div>
                </div>
                <p style="font-size: 15px; margin-bottom: 16px; line-height: 1.6;">${pts > 0 ? `Ваш уровень активности ${pctAbove >= 0 ? 'превышает' : 'ниже'} среднего по <strong>${user.city}</strong> на <strong style="color: var(--accent);">${Math.abs(pctAbove)}%</strong>.` : 'Начните участвовать в мероприятиях, чтобы набрать баллы.'}</p>
                <div class="flex-between">
                  <span style="font-size: 12px; color: var(--text-dim);">До Менторской встречи</span>
                  <span style="font-size: 14px; color: var(--accent); font-weight: bold;">${toNextLevel} баллов</span>
                </div>
              `;
            })()}
          </div>
        </div>

        <div>
           <div class="flex-between" style="margin-bottom: 24px;">
             <h3 style="font-size: 20px; font-family: var(--font-display);">Активные события</h3>
           </div>
           
           <div style="display: flex; gap: 8px; margin-bottom: 20px;">
             <button class="btn btn-filter active" id="filter-ongoing" style="font-size: 12px; padding: 8px 16px;">Зарегистрирован</button>
             <button class="btn btn-filter" id="filter-past" style="font-size: 12px; padding: 8px 16px;">Участвовал</button>
           </div>

           <div id="events-registered" style="display: flex; flex-direction: column; gap: 16px;">
             ${(user.eventsRegistered && user.eventsRegistered.length > 0) ? getEvents().filter(e => user.eventsRegistered.includes(e.id)).map(event => `
               <div id="ev-${event.id}" class="glass" style="padding: 16px 24px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.05);">
                 <div>
                   <div style="font-weight: 600; margin-bottom: 4px; font-size: 15px;">${event.title}</div>
                   <div style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.05em;">${event.date} • Готовится</div>
                 </div>
                 <div style="display: flex; gap: 12px; align-items: center;">
                   <div style="color: var(--text-dim); font-family: var(--font-display); font-weight: 800; font-size: 14px;">Ожидание</div>
                   <button class="btn glass" onclick="cancelEvent('${event.id}')" style="padding: 6px 12px; font-size: 12px; color: #ff4d4d;" title="Отменить заявку">Отменить</button>
                 </div>
               </div>
             `).join('') : '<div class="glass" style="padding: 16px; border-radius: 12px; text-align: center; color: var(--text-dim);">У вас пока нет активных заявок</div>'}
           </div>

           <div id="events-participated" style="display: none; flex-direction: column; gap: 16px;">
             ${participatedList.length > 0 ? participatedList.map(event => `
               <div class="glass" style="padding: 16px 24px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.05);">
                 <div>
                   <div style="font-weight: 600; margin-bottom: 4px; font-size: 15px;">${event.title}</div>
                   <div style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.05em;">${event.date} • Завершено</div>
                 </div>
                 <div style="color: var(--primary); font-family: var(--font-display); font-weight: 800; font-size: 16px;">+${event.points} баллов</div>
               </div>
             `).join('') : '<div class="glass" style="padding: 40px; border-radius: 12px; text-align: center; color: var(--text-dim); border: 1px dashed rgba(255,255,255,0.1);">Вы еще не участвовали в мероприятиях</div>'}
           </div>
        </div>
      </div>
    </div>
  `;
  attachEventHandlers(content);

  document.getElementById('filter-ongoing').onclick = (e) => {
    e.target.classList.add('active');
    document.getElementById('filter-past').classList.remove('active');
    document.getElementById('events-registered').style.display = 'flex';
    document.getElementById('events-participated').style.display = 'none';
  };
  document.getElementById('filter-past').onclick = (e) => {
    e.target.classList.add('active');
    document.getElementById('filter-ongoing').classList.remove('active');
    document.getElementById('events-participated').style.display = 'flex';
    document.getElementById('events-registered').style.display = 'none';
  };
}

function renderOrganizerPage() {
  const user = getCurrentUser();
  const myEvents = getEvents().filter(e => e.organizer === user.name);

  content.innerHTML = `
    <div class="animate-fade">
      <div class="flex-between" style="margin-bottom: 40px;">
        <div>
          <h2 style="font-size: 32px; margin-bottom: 8px; font-family: var(--font-display);">Личный кабинет Организатора</h2>
          <p style="color: var(--text-muted);">Управляйте своими мероприятиями и отслеживайте вовлеченность.</p>
        </div>
        <button class="btn btn-primary btn-create-event" style="padding: 12px 24px; font-weight: 600;">+ Создать событие</button>
      </div>

      <div class="stat-card-row">
        <div class="card glass">
          <div style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px;">Проведено событий</div>
          <div style="font-size: 32px; font-weight: 800; color: var(--primary);">${myEvents.length}</div>
        </div>
        <div class="card glass">
          <div style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px;">Всего участников</div>
          <div style="font-size: 32px; font-weight: 800; color: var(--secondary);">${myEvents.reduce((sum, e) => sum + getEventParticipants(e.id).length, 0)}</div>
        </div>
        <div class="card glass">
          <div style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px;">Просмотры</div>
          <div style="font-size: 32px; font-weight: 800; color: var(--accent);">${myEvents.reduce((sum, e) => sum + getViews(e.id), 0)}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 32px;">
        <div class="card glass-premium">
          <h3 style="margin-bottom: 24px; font-size: 20px;">Ваши мероприятия</h3>
          <div style="display: flex; flex-direction: column; gap: 16px;">
            ${myEvents.length > 0 ? myEvents.map(e => `
              <div id="org-ev-${e.id}" class="glass" style="padding: 20px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; border-left: 4px solid ${e.status === 'pending' ? 'var(--secondary)' : (e.status === 'rejected' ? '#ff4d4d' : 'var(--primary)')}">
                <div>
                  <div style="font-weight: 600; font-size: 16px; margin-bottom: 4px;">${e.title}</div>
                  <div style="font-size: 12px; color: var(--text-dim);">${e.date} • ${e.category}</div>
                  <div style="font-size: 10px; color: ${e.status === 'pending' ? 'var(--secondary)' : (e.status === 'rejected' ? '#ff4d4d' : 'var(--primary)')}; text-transform: uppercase; margin-top: 4px; font-weight: 800;">
                    ${e.status === 'pending' ? 'На модерации' : (e.status === 'rejected' ? 'Отклонено' : 'Одобрено')}
                  </div>
                </div>
                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                  <button class="btn glass" onclick="viewStats('${e.id}', '${e.title}')" style="padding: 8px 16px; font-size: 12px;">Статистика</button>
                  <button class="btn btn-primary" onclick="viewParticipants('${e.id}')" style="padding: 8px 16px; font-size: 12px;">Участники</button>
                  ${e.status === 'approved' && !e.finished ? `<button class="btn glass" onclick="finishEvent('${e.id}')" style="padding: 8px 16px; font-size: 12px; color: var(--accent);">Завершить</button>` : ''}
                  ${e.finished ? '<span style="font-size: 11px; color: var(--accent); font-weight: 700;">Завершено</span>' : ''}
                  <button class="btn glass" onclick="deleteEvent('${e.id}')" style="padding: 8px 16px; font-size: 12px; color: #ff4d4d;" title="Удалить">✕</button>
                </div>
              </div>
            `).join('') : '<div style="color: var(--text-dim); padding: 12px;">У вас пока нет мероприятий. Нажмите "Создать событие", чтобы начать.</div>'}
          </div>
        </div>

        <div class="card glass">
          <h3 style="margin-bottom: 24px; font-size: 20px;">Отчеты</h3>
          <div style="display: flex; flex-direction: column; gap: 12px;">
            ${getOrgReports(user.id).length > 0 ? getOrgReports(user.id).map(r => `
              <div class="glass flex-between" style="padding: 12px 16px; border-radius: 12px; align-items: center;">
                <div style="display: flex; align-items: center; gap: 12px;">
                  <span>📄</span>
                  <div>
                    <div style="font-size: 13px; font-weight: 600;">${r.name}</div>
                    <div style="font-size: 10px; color: var(--text-dim);">${r.date}</div>
                  </div>
                </div>
                <div style="display: flex; gap: 8px;">
                  ${r.data ? `<button class="btn glass" onclick="downloadOrgReport('${r.data}', '${r.name}')" style="padding: 6px; font-size: 12px;">Скачать</button>` : ''}
                  <button class="btn glass" onclick="deleteOrgReport('${r.id}')" style="padding: 6px; font-size: 12px; color: #ff4d4d;" title="Удалить">✕</button>
                </div>
              </div>
            `).join('') : '<div style="color: var(--text-dim); font-size: 12px;">Нет загруженных отчетов</div>'}
            <label class="btn glass" style="cursor: pointer; text-align: center; padding: 16px;">
              📤 Загрузить PDF
              <input type="file" accept=".pdf" id="org-pdf-upload" style="display: none;">
            </label>
          </div>
        </div>
      </div>
    </div>
  `;
  attachEventHandlers(content);
}

function renderAdmin() {
  const pendingEvents = getEvents().filter(e => e.status === 'pending');

  content.innerHTML = `
    <div class="animate-fade">
      <div style="margin-bottom: 40px;">
        <h2 style="font-size: 32px; margin-bottom: 8px; font-family: var(--font-display);">Кадровый инспектор (HR)</h2>
        <p style="color: var(--text-muted);">Инструменты глобального мониторинга резерва и настройки алгоритмов.</p>
      </div>

      <div class="card glass-premium" style="margin-bottom: 40px;">
        <h3 style="margin-bottom: 24px; font-size: 18px;">Настройка алгоритма рейтинга</h3>
        <div style="overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <thead>
              <tr style="text-align: left; border-bottom: 1px solid var(--border);">
                <th style="padding: 12px; color: var(--text-dim);">Категория</th>
                <th style="padding: 12px; color: var(--text-dim);">Коэффициент (Вес)</th>
                <th style="padding: 12px; color: var(--text-dim);">Пример (база 100)</th>
              </tr>
            </thead>
            <tbody>
              ${Object.entries(JSON.parse(localStorage.getItem('mp_settings') || '{"weights":{}}').weights || {}).map(([cat, weight]) => `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.03);">
                  <td style="padding: 12px; font-weight: 600;">${cat}</td>
                  <td style="padding: 12px;">
                    <input type="number" step="0.1" value="${weight}" onchange="updateWeight('${cat}', this.value)" class="glass" style="width: 70px; padding: 4px 8px; border-radius: 6px;">
                  </td>
                  <td style="padding: 12px; color: var(--primary); font-weight: bold;">${Math.round(100 * weight)} XP</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <p style="margin-top: 16px; font-size: 11px; color: var(--text-dim);">* Формула: баллы = База × Сложность × Вес категории</p>
        </div>
      </div>

      <div class="card glass-premium flex-between" style="margin-bottom: 40px; align-items: center;">
        <h3 style="font-size: 18px; margin: 0;">Фильтрация кандидатов</h3>
        <button class="btn btn-primary btn-export" style="justify-content: center; font-weight: 600;">Выгрузить Топ-100</button>
      </div>

      <div class="card glass" style="margin-bottom: 40px;">
        <h3 style="margin-bottom: 24px; font-size: 18px;">Модерация мероприятий</h3>
        <div id="admin-pending-events" style="display: flex; flex-direction: column; gap: 16px;">
           ${pendingEvents.map(e => `
             <div class="glass flex-between" style="padding: 20px; border-radius: 16px; border-left: 4px solid var(--secondary);">
               <div>
                  <div style="font-weight: 600; font-size: 15px; margin-bottom: 4px;">${e.title}</div>
                  <div style="font-size: 12px; color: var(--text-dim);">${e.organizer} • Создано на модерацию</div>
               </div>
               <div style="display: flex; gap: 12px;">
                 <button class="btn btn-primary" onclick="approveEvent('${e.id}')" style="padding: 8px; font-size: 16px; font-weight: 600; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%;" title="Одобрить">✓</button>
                 <button class="btn glass" onclick="rejectEvent('${e.id}')" style="padding: 8px; font-size: 16px; font-weight: 600; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; color: #ff4d4d;" title="Отклонить">✕</button>
               </div>
             </div>
           `).join('')}
           ${pendingEvents.length === 0 ? '<div style="color: var(--text-dim); font-size: 13px;">Нет новых мероприятий на модерации</div>' : ''}
        </div>
      </div>

      <div class="card glass">
        <h3 style="margin-bottom: 24px; font-size: 18px;">Очередь верификации организаторов</h3>
        <div id="admin-pending-orgs" style="display: flex; flex-direction: column; gap: 16px;">
           ${getPendingOrganizers().map(u => `
             <div class="flex-between glass" style="padding: 20px; border-radius: 16px; background: rgba(255,255,255,0.02);">
               <div style="display: flex; gap: 16px; align-items: center;">
                 <img src="${u.avatar}" style="width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--primary);">
                 <div>
                   <div style="font-size: 15px; font-weight: 700;">${u.name}</div>
                   <div style="font-size: 12px; color: var(--text-dim);">${u.city} • Возраст 18+</div>
                 </div>
               </div>
               <div style="display: flex; gap: 12px;">
                 <button class="btn glass btn-view-org" onclick='showModal("userProfile", ${JSON.stringify(u).replace(/'/g, "&#39;")})' style="padding: 8px 16px; font-size: 12px; border-radius: 20px;">Профиль</button>
                 <button class="btn btn-primary" onclick="approveOrganizerHandler('${u.id}')" style="padding: 8px; font-size: 16px; font-weight: 600; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%;" title="Одобрить">✓</button>
                 <button class="btn glass" onclick="rejectOrganizerHandler('${u.id}')" style="padding: 8px; font-size: 16px; font-weight: 600; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; color: #ff4d4d;" title="Отказать">✕</button>
               </div>
             </div>
           `).join('')}
           ${getPendingOrganizers().length === 0 ? '<div style="color: var(--text-dim); font-size: 13px;">Нет заявок на статус организатора</div>' : ''}
        </div>
      </div>
    </div>
  `;
  attachEventHandlers(content);
}

function renderLogin() {
  content.innerHTML = `
    <div class="auth-container animate-fade">
      <div class="card glass-premium" style="text-align: center; padding: 48px;">
        <svg width="96" height="96" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="margin-bottom: 32px; filter: drop-shadow(0 0 15px var(--primary-glow));">
          <defs>
            <linearGradient id="gradient-bolt-auth" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#a855f7" />
              <stop offset="100%" stop-color="#3b82f6" />
            </linearGradient>
          </defs>
          <path d="M13 2.5L3 14H11.5L10 21.5L20 10H11.5L13 2.5Z" fill="url(#gradient-bolt-auth)" />
        </svg>
        <h2 style="margin-bottom: 8px; font-family: var(--font-display);">Вход в аккаунт</h2>
        <p style="color: var(--text-dim); margin-bottom: 40px; font-size: 14px;">Добро пожаловать в Молодёжный Парламент</p>
        
        <form id="login-form" style="display: flex; flex-direction: column; gap: 16px;">
          <input type="text" id="login-email" placeholder="Email или Никнейм" class="glass" required>
          <div style="position: relative;">
            <input type="password" id="login-password" placeholder="Пароль" class="glass" style="padding-right: 44px;" required>
            <button type="button" class="btn-toggle-pass" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; color: var(--text-dim); cursor: pointer; display: flex; align-items: center; justify-content: center;">
               <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
          </div>
          <button type="button" onclick="showModal('forgotPassword')" style="background: none; border: none; color: var(--primary); font-size: 13px; text-align: left; cursor: pointer; font-weight: 600; margin-top: -4px;">Забыли пароль?</button>
          <button type="submit" class="btn btn-primary" style="width: 100%; justify-content: center; height: 52px; font-size: 16px; font-weight: 700; margin-top: 8px;">Войти</button>
          <div id="login-err" class="validation-msg" style="display: none; text-align: center; font-size: 13px;"></div>
        </form>
        
        <p style="margin-top: 24px; font-size: 14px; color: var(--text-muted);">Ещё нет аккаунта? <a href="${ROUTES.SIGNUP}" data-link style="color: var(--accent); text-decoration: none; font-weight: 700;">Регистрация</a></p>
      </div>
    </div>
  `;

  document.querySelectorAll('.btn-toggle-pass').forEach(btn => {
    btn.onclick = () => {
      const input = document.getElementById('login-password');
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.innerHTML = input.type === 'password' ? 
        `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>` : 
        `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path><line x1="2" y1="2" x2="22" y2="22"></line></svg>`;
    };
  });

  document.getElementById('login-form').onsubmit = (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass = document.getElementById('login-password').value;
    const errBlock = document.getElementById('login-err');
    errBlock.style.display = 'none';
    errBlock.classList.remove('visible');

    try {
      const res = login(email, pass);
      if (res) {
        navigate(ROUTES.DASHBOARD);
        window.location.reload();
      }
    } catch (err) {
      errBlock.innerText = err.message;
      errBlock.style.display = 'block';
      setTimeout(() => errBlock.classList.add('visible'), 10);
    }
  };
}

function renderSignup() {
  content.innerHTML = `
    <div class="auth-container animate-fade">
      <div class="card glass-premium" style="text-align: center; padding: 48px;">
        <h2 style="margin-bottom: 8px; font-family: var(--font-display);">Регистрация</h2>
        <p style="color: var(--text-dim); margin-bottom: 40px; font-size: 14px;">Станьте частью новой элиты кадров</p>
        
        <form id="signup-form" style="display: flex; flex-direction: column; gap: 16px;">
          <input type="text" id="signup-name" placeholder="Полное имя (ФИО)" class="glass" required>
          <input type="email" id="signup-email" placeholder="Email почта" class="glass" required>
          
          <div id="signup-city-container"></div>
          
          <div style="display: grid; grid-template-columns: 1fr; gap: 16px;">
            <div style="text-align: left;">
              <label style="font-size: 10px; color: var(--text-dim); text-transform: uppercase; margin-left: 12px; margin-bottom: 4px; display: block;">Дата рождения</label>
              <input type="date" id="signup-dob" class="glass" required>
            </div>
          </div>

          <div style="display: flex; background: rgba(255,255,255,0.05); border-radius: 12px; padding: 4px; margin-top: 4px;">
            <label class="role-selector" style="flex: 1; padding: 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; font-weight: 600; text-align: center; border-radius: 8px; transition: 0.3s;">
              <input type="radio" name="role" value="participant" checked style="display: none;"> Участник
            </label>
            <label class="role-selector" style="flex: 1; padding: 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; font-weight: 600; text-align: center; border-radius: 8px; transition: 0.3s;">
              <input type="radio" name="role" value="organizer" style="display: none;"> Организатор
            </label>
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px;">
            <div style="position: relative;">
              <input type="password" id="signup-password" placeholder="Пароль" class="glass" style="padding-right: 76px;" required>
              <div style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); display: flex; gap: 12px;">
                 <button type="button" id="btn-gen-pass" style="background: none; border: none; color: var(--text-dim); cursor: pointer;" title="Генерация">
                   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"></path><path d="m14 7 3 3"></path><path d="M5 6v4"></path><path d="M19 14v4"></path><path d="M10 2v2"></path><path d="M7 8H3"></path><path d="M21 16h-4"></path><path d="M11 3H9"></path></svg>
                 </button>
                 <button type="button" class="btn-toggle-pass-reg" style="background: none; border: none; color: var(--text-dim); cursor: pointer; display: flex; align-items: center;">
                   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>
                 </button>
              </div>
            </div>
            <div class="validation-msg" id="pass-val" style="text-align: left; padding-left: 12px; font-size: 11px; line-height: 1.2;">Не хватает символов...</div>
            <div style="position: relative;">
              <input type="password" id="signup-confirm" placeholder="Повторите пароль" class="glass" required>
            </div>
          </div>
          
          <button type="submit" class="btn btn-primary" style="width: 100%; justify-content: center; height: 54px; font-size: 16px; font-weight: 700; margin-top: 8px;">Создать профиль</button>
          <div id="signup-err" class="validation-msg" style="display: none; text-align: center; font-size: 13px; margin-top: 8px;"></div>
        </form>
        
        <p style="margin-top: 32px; font-size: 14px; color: var(--text-muted);">Уже зарегистрированы? <a href="${ROUTES.LOGIN}" data-link style="color: var(--accent); text-decoration: none; font-weight: 700;">Войти</a></p>
      </div>
    </div>
  `;

  renderCitySearch(document.getElementById('signup-city-container'), 'Ваш город');

  const passInput = document.getElementById('signup-password');
  const passVal = document.getElementById('pass-val');
  passInput.oninput = () => {
    const val = passInput.value;
    let msg = "";
    if (val.length < 8) msg = "Минимум 8 символов";
    else if (!/[0-9]/.test(val)) msg = "Добавьте цифру";
    else if (!/[A-Z]/.test(val) && !/[А-Я]/.test(val)) msg = "Добавьте заглавную букву";
    
    if (msg) {
      passVal.innerText = msg;
      passVal.classList.add('visible');
    } else {
      passVal.classList.remove('visible');
    }
  };

  const updateRoleStyles = () => {
    document.querySelectorAll('.role-selector').forEach(lbl => {
      const radio = lbl.querySelector('input');
      if (radio.checked) {
        lbl.style.background = 'var(--primary)';
        lbl.style.color = 'white';
      } else {
        lbl.style.background = 'transparent';
        lbl.style.color = 'var(--text-dim)';
      }
    });
  };
  document.querySelectorAll('input[name="role"]').forEach(radio => {
    radio.addEventListener('change', updateRoleStyles);
  });
  updateRoleStyles();

  document.getElementById('btn-gen-pass').onclick = () => {
    const lowers = "abcdefghijklmnopqrstuvwxyz";
    const uppers = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const numbers = "0123456789";
    const specials = "!@#$%^&*";
    const all = lowers + uppers + numbers + specials;
    
    let pass = "";
    pass += lowers.charAt(Math.floor(Math.random() * lowers.length));
    pass += uppers.charAt(Math.floor(Math.random() * uppers.length));
    pass += numbers.charAt(Math.floor(Math.random() * numbers.length));
    pass += specials.charAt(Math.floor(Math.random() * specials.length));
    for (let i = 0; i < 8; i++) pass += all.charAt(Math.floor(Math.random() * all.length));
    // Shuffle
    pass = pass.split('').sort(() => 0.5 - Math.random()).join('');
    
    passInput.value = pass;
    passInput.type = 'text';
    const confirmInput = document.getElementById('signup-confirm');
    confirmInput.value = pass;
    confirmInput.type = 'text';
    passInput.oninput();
  };

  document.querySelectorAll('.btn-toggle-pass-reg').forEach(btn => {
    btn.onclick = () => {
      const input1 = document.getElementById('signup-password');
      const input2 = document.getElementById('signup-confirm');
      if (input1 && input2) {
        let isPass = input1.type === 'password';
        input1.type = isPass ? 'text' : 'password';
        input2.type = isPass ? 'text' : 'password';
        btn.innerHTML = input1.type === 'password' ? 
          `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>` : 
          `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path><line x1="2" y1="2" x2="22" y2="22"></line></svg>`;
      }
    };
  });

  document.getElementById('signup-form').onsubmit = (e) => {
    e.preventDefault();
    const errBlock = document.getElementById('signup-err');
    errBlock.style.display = 'none';
    errBlock.classList.remove('visible');

    if (passVal.classList.contains('visible')) return;
    if (passInput.value !== document.getElementById('signup-confirm').value) {
      errBlock.innerText = "Пароли не совпадают!";
      errBlock.style.display = 'block';
      setTimeout(() => errBlock.classList.add('visible'), 10);
      return;
    }
    const userData = {
      name: document.getElementById('signup-name').value,
      email: document.getElementById('signup-email').value,
      password: passInput.value,
      city: document.querySelector('.city-input').value || 'Не указан',
      direction: 'IT', // Default for now or add a selector
      requestedRole: document.querySelector('input[name="role"]:checked').value
    };
    try {
      const res = signup(userData);
      if (res) {
        navigate(ROUTES.DASHBOARD);
        window.location.reload();
      }
    } catch (err) {
      errBlock.innerText = err.message;
      errBlock.style.display = 'block';
      setTimeout(() => errBlock.classList.add('visible'), 10);
    }
  };
}

// --- Helpers ---

function renderCitySearch(container, placeholder) {
  container.className = 'search-container';
  container.style.position = 'relative';
  container.style.zIndex = '101';
  container.innerHTML = `
    <input type="text" placeholder="${placeholder}" class="glass city-input" autocomplete="off" required>
    <div class="search-dropdown"></div>
  `;

  const input = container.querySelector('.city-input');
  const dropdown = container.querySelector('.search-dropdown');

  input.oninput = () => {
    const val = input.value.toLowerCase();
    if (!val) { dropdown.style.display = 'none'; return; }
    const matches = RUSSIAN_CITIES.filter(c => c.toLowerCase().startsWith(val)).slice(0, 10);
    if (matches.length) {
      dropdown.innerHTML = matches.map(m => `<div>${m}</div>`).join('');
      dropdown.style.display = 'block';
      dropdown.querySelectorAll('div').forEach(div => {
        div.onclick = () => {
          input.value = div.innerText;
          dropdown.style.display = 'none';
        };
      });
    } else {
      dropdown.style.display = 'none';
    }
  };

  document.addEventListener('click', () => dropdown.style.display = 'none');
}

function attachEventHandlers(container) {
  // Confirm Participation
  container.querySelectorAll('.btn-participate').forEach(btn => {
    btn.addEventListener('click', () => {
      const user = getCurrentUser();
      if (user && (user.role === ROLES.ADMIN || user.role === ROLES.ORGANIZER)) {
        showConfirmModal('Служебные аккаунты (организаторы/инспекторы) не могут участвовать в мероприятиях.', () => {});
        return;
      }
      showConfirmModal(`Вы подтверждаете участие в мероприятии "${btn.dataset.title}"?`, () => {
        const evId = btn.dataset.id;
        const orgId = btn.dataset.orgId || '';
        
        if (user && evId) {
          user.eventsRegistered = user.eventsRegistered || [];
          if (!user.eventsRegistered.includes(evId)) {
            user.eventsRegistered.push(evId);
            localStorage.setItem('mp_user_session', JSON.stringify(user));
            // Also persist to DB
            const users = getDBUsers();
            const idx = users.findIndex(u => u.id === user.id);
            if (idx !== -1) { users[idx] = user; saveDBUsers(users); }
            
            if (orgId) {
              addNotification(orgId, `Новый участник ${user.name} записался на "${btn.dataset.title}"!`, 'event');
            }
            addNotification(user.id, `Вы успешно записались на мероприятие "${btn.dataset.title}".`, 'success');
          }
        }
        btn.innerText = 'Заявка отправлена';
        btn.disabled = true;
        btn.classList.add('glass');
      });
    });
  });

  // Filters
  container.querySelectorAll('.btn-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      const grid = document.getElementById('events-grid');
      if (grid) {
        grid.querySelectorAll('.event-card').forEach(card => {
          card.style.display = (filter === 'Все' || card.dataset.category === filter) ? 'grid' : 'none';
        });
      }
    });
  });

  // Organizer Modal
  container.querySelectorAll('.organizer-link').forEach(link => {
    link.onclick = () => showModal('organizerProfile');
  });

  // Buttons Logic
  if (container.querySelector('.btn-create-event')) {
    container.querySelector('.btn-create-event').onclick = () => showModal('createEvent');
  }
  if (container.querySelector('#btn-edit-profile')) {
    container.querySelector('#btn-edit-profile').onclick = () => showModal('editProfile');
  }
  if (container.querySelector('#btn-change-avatar')) {
    container.querySelector('#btn-change-avatar').onclick = () => showModal('changeAvatar');
  }
  if (container.querySelector('.btn-export')) {
    container.querySelector('.btn-export').onclick = () => showModal('pdfExport');
  }

  // PDF Upload for organizers
  const pdfUpload = container.querySelector('#org-pdf-upload');
  if (pdfUpload) {
    pdfUpload.onchange = (e) => {
      const file = e.target.files[0];
      if (file && file.type === 'application/pdf') {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const user = getCurrentUser();
          addOrgReport(user.id, { name: file.name, data: ev.target.result });
          addNotification(user.id, `Отчет "${file.name}" успешно загружен.`, 'success');
          renderOrganizerPage();
        };
        reader.readAsDataURL(file);
      } else if (file) {
        showConfirmModal('Можно загружать только PDF файлы!', () => {});
      }
    };
  }
}

function showConfirmModal(message, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.85); backdrop-filter: blur(16px); display: flex; align-items: center; justify-content: center; z-index: 4000; animation: fadeIn 0.3s;`;
  
  overlay.innerHTML = `
    <div class="card glass-premium animate-fade" style="width: 360px; text-align: center; padding: 40px;">
      <div style="font-size: 48px; margin-bottom: 24px;">🎯</div>
      <h3 style="margin-bottom: 12px; font-size: 20px;">Подтверждение</h3>
      <p style="color: var(--text-dim); margin-bottom: 40px; font-size: 14px; line-height: 1.5;">${message}</p>
      <div style="display: flex; gap: 12px;">
        <button class="btn btn-primary" id="m-confirm" style="flex: 1; justify-content: center;">Да</button>
        <button class="btn glass" id="m-cancel" style="flex: 1; justify-content: center; background: rgba(255,255,255,0.05);">Отмена</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#m-cancel').onclick = () => document.body.removeChild(overlay);
  overlay.querySelector('#m-confirm').onclick = () => {
    onConfirm();
    document.body.removeChild(overlay);
  };
}

function showModal(type, data) {
  // Remove existing modals before creating a new one
  const existingModals = document.querySelectorAll('.modal-overlay-custom, [style*="z-index: 3000"]');
  existingModals.forEach(m => {
    if (m.parentNode) m.parentNode.removeChild(m);
  });

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay-custom';
  overlay.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); backdrop-filter: blur(12px); display: flex; align-items: center; justify-content: center; z-index: 3000; animation: fadeIn 0.2s;`;
  
  const contentModal = document.createElement('div');
  contentModal.className = 'glass-premium animate-fade';
  contentModal.style.cssText = `width: 90%; max-width: 500px; padding: 40px; border-radius: 20px; position: relative; max-height: 85vh; overflow-y: auto; border: 1px solid rgba(255,255,255,0.1);`;

  const user = getCurrentUser();

  if (type === 'createEvent') {
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 32px; font-family: var(--font-display);">Новое мероприятие</h2>
      <div style="display: flex; flex-direction: column; gap: 20px;">
        <input type="text" placeholder="Заголовок" class="glass">
        <textarea placeholder="Полное описание" class="glass" style="min-height: 120px;"></textarea>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
          <input type="date" class="glass">
          <input type="number" placeholder="Базовые баллы" class="glass">
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
          <input type="number" placeholder="Количество победителей" class="glass" id="m-winners-limit" value="1">
          <input type="number" placeholder="Макс. участников" class="glass" id="m-max-participants" value="50">
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
          <select class="glass">
            <option>IT</option>
            <option>Медиа</option>
            <option>Социальное проектирование</option>
            <option>Управление</option>
            <option>Экология</option>
          </select>
          <input type="number" step="0.1" placeholder="Сложность (1.0-2.0)" class="glass" value="1.0">
        </div>
        <input type="text" placeholder="Бонусы (через запятую)" class="glass">
        <select id="m-city-select" class="glass" style="width: 100%; border: none; outline: none; background: rgba(255,255,255,0.05); color: var(--text); padding: 12px 16px; border-radius: 12px;">
          <option value="" disabled selected>Город проведения</option>
          ${RUSSIAN_CITIES.map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>
        <div style="display: flex; gap: 16px; margin-top: 24px;">
          <button class="btn btn-primary" style="flex: 1; justify-content: center;" id="m-save">На модерацию</button>
          <button class="btn glass" style="flex: 1; justify-content: center;" id="m-close">Отмена</button>
        </div>
      </div>
    `;
    setTimeout(() => {
      document.getElementById('m-save').onclick = () => {
         const title = contentModal.querySelector('input[placeholder="Заголовок"]').value;
         const date = contentModal.querySelector('input[type="date"]').value;
         const city = contentModal.querySelector('#m-city-select').value;
         const pointsStr = contentModal.querySelector('input[placeholder="Базовые баллы"]').value;
         const complexityStr = contentModal.querySelector('input[placeholder="Сложность (1.0-2.0)"]').value;

         if (!title) { alert("Укажите заголовок!"); return; }
         if (!date) { alert("Укажите дату проведения!"); return; }
         if (!city || !RUSSIAN_CITIES.includes(city)) { alert("Выберите город проведения!"); return; }
         
         const points = parseInt(pointsStr) || 0;
         if (points <= 0 || points > 500) { alert("Баллы должны быть от 1 до 500!"); return; }

         const complexity = parseFloat(complexityStr) || 1.0;
         if (complexity <= 0 || complexity > 2.0) { alert("Сложность должна быть от 0.1 до 2.0!"); return; }

         const winnersLimit = parseInt(contentModal.querySelector('#m-winners-limit').value) || 1;
         const maxParticipants = parseInt(contentModal.querySelector('#m-max-participants').value) || 50;

         const events = getEvents();
         events.unshift({
            id: 'e' + Date.now(),
            title: title,
            description: contentModal.querySelector('textarea').value || '',
            date: date,
            points: points,
            organizer: user.name,
            organizerId: user.id,
            category: contentModal.querySelector('select').value || 'Разное',
            complexity: complexity,
            city: city,
            winnersLimit: winnersLimit,
            maxParticipants: maxParticipants,
            bonuses: contentModal.querySelector('input[placeholder="Бонусы (через запятую)"]').value.split(',').map(b=>b.trim()).filter(b=>b),
            image: `https://api.dicebear.com/7.x/shapes/svg?seed=${Date.now()}&backgroundColor=6366f1`,
            status: 'pending'
         });
         saveEvents(events);
         document.body.removeChild(overlay);
         renderOrganizerPage();
      };
    }, 10);
  } else if (type === 'pdfExport') {
    contentModal.style.maxWidth = '600px';
    contentModal.innerHTML = `
      <div style="position: relative;">
        <button id="m-back" style="position: absolute; top: -10px; left: -10px; background: none; border: none; cursor: pointer; color: var(--text-dim); font-size: 20px;" title="Назад">←</button>
        <h2 style="margin-bottom: 24px; font-family: var(--font-display); text-align: center;">Выгрузка Топ-100</h2>
        <div style="display: flex; flex-direction: column; gap: 16px; margin-bottom: 24px;">
          <div>
            <label style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; margin-left: 12px; margin-bottom: 6px; display: block;">Направление</label>
            <select class="glass" id="pdf-direction">
              <option value="">Все направления</option>
              <option>IT</option>
              <option>Медиа</option>
              <option>Социальное проектирование</option>
              <option>Управление</option>
              <option>Экология</option>
            </select>
          </div>
          <div>
            <label style="font-size: 11px; color: var(--text-dim); text-transform: uppercase; margin-left: 12px; margin-bottom: 6px; display: block;">Минимальное кол-во баллов</label>
            <input type="text" placeholder="Например: 100" class="glass" id="pdf-min-points" style="width: 100%;">
          </div>
        </div>
        <button class="btn btn-primary" id="m-download" style="width: 100%; justify-content: center; height: 50px; font-weight: 700;">📥 Скачать PDF</button>
      </div>
    `;
    setTimeout(() => {
      const minInput = contentModal.querySelector('#pdf-min-points');
      if (minInput) {
        minInput.oninput = (e) => {
          e.target.value = e.target.value.replace(/[^0-9]/g, '');
        };
      }

      contentModal.querySelector('#m-back').onclick = () => document.body.removeChild(overlay);
      contentModal.querySelector('#m-download').onclick = () => {
        const direction = contentModal.querySelector('#pdf-direction').value;
        const minPts = parseInt(contentModal.querySelector('#pdf-min-points').value) || 0;
        
        const dbUsers = getDBUsers().filter(u => u.role === ROLES.PARTICIPANT);
        let combined = [...dbUsers, ...mockData.leaderboard];
        if (direction) combined = combined.filter(u => u.direction === direction);
        if (minPts > 0) combined = combined.filter(u => u.points >= minPts);
        combined = combined.sort((a,b) => b.points - a.points).slice(0, 100);
        
        exportToPDF(combined, { direction, minPoints: minPts });
        document.body.removeChild(overlay);
      };
    }, 10);
    overlay.appendChild(contentModal);
    document.body.appendChild(overlay);
    return;
  } else if (type === 'exportReport') {
    contentModal.innerHTML = `
      <div style="text-align: center;">
        <button id="m-back" style="position: absolute; top: 16px; left: 16px; background: none; border: none; cursor: pointer; color: var(--text-dim); font-size: 20px;" title="Назад">←</button>
        <div style="font-size: 48px; margin-bottom: 16px;">📄</div>
        <h2 style="margin-bottom: 16px; font-family: var(--font-display);">PDF выгрузка</h2>
        <p style="color: var(--text-dim); margin-bottom: 24px;">Отчет по кандидату <strong style="color: var(--accent);">${data}</strong> сформирован.</p>
        <button class="btn btn-primary" id="m-close" style="width: 100%; justify-content: center;">Закрыть</button>
      </div>
    `;
    setTimeout(() => {
      const backBtn = contentModal.querySelector('#m-back');
      if (backBtn) backBtn.onclick = () => document.body.removeChild(overlay);
    }, 10);
  } else if (type === 'eventStats') {
    const { id, title } = data;
    const participants = getEventParticipants(id);
    const applicantCount = participants.length;
    const views = getViews(id);
    const conversion = views > 0 ? Math.round((applicantCount / views) * 100) : 0;
    
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 24px; font-family: var(--font-display);">Статистика: ${title}</h2>
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div class="glass flex-between" style="padding: 16px; border-radius: 12px;">
          <span style="color: var(--text-dim);">Просмотры (охват)</span>
          <span style="font-weight: 800; color: var(--primary); font-size: 18px;">${views}</span>
        </div>
        <div class="glass flex-between" style="padding: 16px; border-radius: 12px;">
          <span style="color: var(--text-dim);">Заявки (Конверсия)</span>
          <span style="font-weight: 800; color: var(--accent); font-size: 18px;">${applicantCount} (${conversion}%)</span>
        </div>
        <div class="glass flex-between" style="padding: 16px; border-radius: 12px;">
          <span style="color: var(--text-dim);">Фактические участники</span>
          <span style="font-weight: 800; color: var(--secondary); font-size: 18px;">${participants.filter(u => u.eventsParticipated && u.eventsParticipated.includes(id)).length}</span>
        </div>
      </div>
      <button class="btn glass" id="m-close" style="width: 100%; justify-content: center; margin-top: 24px;">Закрыть</button>
    `;
  } else if (type === 'finishEvent') {
    const eventId = data;
    const ev = getEvents().find(e => e.id === eventId);
    const participants = getEventParticipants(eventId);
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 24px; font-family: var(--font-display);">Завершить: ${ev ? ev.title : ''}</h2>
      <p style="color: var(--text-dim); margin-bottom: 24px;">Выберите победителей мероприятия. Им будут начислены бонусные баллы.</p>
      <div style="display: flex; flex-direction: column; gap: 12px; max-height: 300px; overflow-y: auto; margin-bottom: 24px;">
        ${participants.filter(p => p.eventsParticipated && p.eventsParticipated.includes(eventId)).length > 0 ? 
          participants.filter(p => p.eventsParticipated && p.eventsParticipated.includes(eventId)).map(p => `
          <label class="glass" style="padding: 12px 16px; border-radius: 12px; display: flex; align-items: center; gap: 12px; cursor: pointer;">
            <input type="checkbox" class="winner-check" value="${p.id}" style="accent-color: var(--primary);">
            <span style="font-size: 14px;">${p.name}</span>
            <span style="font-size: 11px; color: var(--text-dim); margin-left: auto;">${p.points || 0} XP</span>
          </label>
        `).join('') : '<div style="color: var(--text-dim); font-size: 13px;">Сначала подтвердите присутствие участников</div>'}
      </div>
      <div style="display: flex; gap: 16px;">
        <button class="btn btn-primary" id="m-finish-save" style="flex: 1; justify-content: center;">Завершить событие</button>
        <button class="btn glass" id="m-close" style="flex: 1; justify-content: center;">Отмена</button>
      </div>
    `;
    setTimeout(() => {
      const saveBtn = document.getElementById('m-finish-save');
      if (saveBtn) {
        saveBtn.onclick = () => {
          const winners = [...contentModal.querySelectorAll('.winner-check:checked')].map(cb => cb.value);
          if (ev.winnersLimit && winners.length > ev.winnersLimit) {
            alert(`Превышено ограничение победителей (${ev.winnersLimit})!`);
            return;
          }
          const events = getEvents();
          const idx = events.findIndex(e => e.id === eventId);
          if (idx !== -1) {
            events[idx].finished = true;
            events[idx].winners = winners;
            saveEvents(events);
          }
          // Award bonus points to winners
          const bonusPts = Math.round((ev.points || 100) * 0.5);
          const users = getDBUsers();
          winners.forEach(winnerId => {
            const uIdx = users.findIndex(u => u.id === winnerId);
            if (uIdx !== -1) {
              users[uIdx].points = (users[uIdx].points || 0) + bonusPts;
              addAchievement(winnerId, { title: 'Победитель: ' + ev.title, event: ev.title });
              addNotification(winnerId, `Поздравляем! Вы стали победителем "${ev.title}" и получили ${bonusPts} бонусных баллов!`, 'success');
            }
          });
          // Remove event from unconfirmed users
          users.forEach(u => {
            if (u.eventsRegistered && u.eventsRegistered.includes(eventId)) {
              u.eventsRegistered = u.eventsRegistered.filter(id => id !== eventId);
            }
          });
          saveDBUsers(users);
          addNotification(user.id, `Мероприятие "${ev.title}" завершено. Победителей: ${winners.length}`, 'system');
          document.body.removeChild(overlay);
          renderOrganizerPage();
        };
      }
    }, 10);
  } else if (type === 'userProfile') {
    let pUser = data || user;
    if (typeof data === 'string') {
        const dbUsers = getDBUsers();
        pUser = dbUsers.find(u => u.id === data) || user;
    }
    const allEvents = getEvents();
    const wonEvents = allEvents.filter(e => e.winners && e.winners.includes(pUser.id));
    
    // Merge real achievements with virtual "Winner" achievements for mock data
    let userAchievements = getAchievements(pUser.id);
    wonEvents.forEach(e => {
        if (!userAchievements.find(a => a.title === 'Победитель: ' + e.title)) {
            userAchievements.push({ title: 'Победитель: ' + e.title, event: e.title, date: e.date });
        }
    });

    const participated = (pUser.eventsParticipated || []).map(eid => allEvents.find(e => e.id === eid)).filter(Boolean);
    const registered = (pUser.eventsRegistered || []).map(eid => allEvents.find(e => e.id === eid)).filter(Boolean);
    
    // Check if online (was active in last 5 min)
    const lastSeen = parseInt(localStorage.getItem('mp_lastseen_' + pUser.id) || '0');
    const isOnline = (Date.now() - lastSeen) < 300000;
    
    contentModal.innerHTML = `
      <div>
         <div style="text-align: center; margin-bottom: 24px;">
           <div style="position: relative; display: inline-block;">
             <img src="${pUser.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + pUser.name}" style="width: 100px; height: 100px; border-radius: 50%; border: 3px solid var(--primary);">
             <div style="position: absolute; bottom: 4px; right: 4px; width: 16px; height: 16px; border-radius: 50%; background: ${isOnline ? '#22c55e' : '#64748b'}; border: 3px solid var(--bg-dark);"></div>
           </div>
           <h2 style="font-family: var(--font-display); margin-top: 12px; font-size: 24px;">${pUser.name}</h2>
           <p style="color: var(--text-dim); margin-bottom: 4px; font-size: 14px;">${pUser.city || '-'} • ${pUser.direction || '-'}</p>
           <span style="font-size: 11px; color: var(--text-dim);">○ ${isOnline ? 'В сети' : 'Был(а) недавно'}</span>
         </div>
         
         <div style="display: flex; justify-content: space-around; background: rgba(255,255,255,0.02); padding: 16px; border-radius: 12px; margin-bottom: 24px; border: 1px solid var(--border);">
            <div style="text-align: center;">
              <div style="font-size: 22px; font-weight: 800; color: var(--primary);">${typeof pUser.points === 'number' ? pUser.points : (pUser.points || 0)}</div>
              <div style="font-size: 10px; text-transform: uppercase; color: var(--text-dim); font-weight: 600;">Баллы</div>
            </div>
            <div style="width: 1px; background: var(--border);"></div>
            <div style="text-align: center;">
              <div style="font-size: 22px; font-weight: 800; color: var(--accent);">${participated.length + registered.length}</div>
              <div style="font-size: 10px; text-transform: uppercase; color: var(--text-dim); font-weight: 600;">Событий</div>
            </div>
            <div style="width: 1px; background: var(--border);"></div>
            <div style="text-align: center;">
              <div style="font-size: 22px; font-weight: 800; color: var(--secondary);">${wonEvents.length}</div>
              <div style="font-size: 10px; text-transform: uppercase; color: var(--text-dim); font-weight: 600;">Побед</div>
            </div>
         </div>
         
         ${wonEvents.length > 0 ? `
         <div style="margin-bottom: 24px;">
           <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">🏆 Победы</h4>
           <div style="display: flex; flex-direction: column; gap: 10px;">
             ${wonEvents.map(e => `<div class="glass" style="padding: 12px 16px; border-radius: 12px; font-size: 14px; border-left: 3px solid var(--secondary); font-weight: 600;">${e.title}</div>`).join('')}
           </div>
         </div>` : ''}
         
         ${participated.length > 0 || registered.length > 0 ? `
         <div style="margin-bottom: 24px;">
           <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">📋 Участие в событиях</h4>
           <div style="display: flex; flex-direction: column; gap: 10px; max-height: 200px; overflow-y: auto;" class="custom-scroll">
             ${[...participated, ...registered].map(e => `
               <div class="glass" style="padding: 12px 16px; border-radius: 12px; font-size: 14px; display: flex; justify-content: space-between; align-items: center;">
                 <span style="font-weight: 600;">${e.title}</span>
                 <span style="color: var(--text-dim); font-size: 12px;">${e.date || 'Не указана'}</span>
               </div>`).join('')}
           </div>
         </div>` : '<div style="margin-bottom: 24px; color: var(--text-dim); font-size: 13px;">📋 Пока не участвовал(а) в событиях</div>'}
         
         ${userAchievements.length > 0 ? `
         <div style="margin-bottom: 24px;">
           <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">🏅 Достижения</h4>
           <div style="display: flex; flex-wrap: wrap; gap: 10px;">
             ${userAchievements.map(a => `<span style="padding: 8px 16px; border-radius: 10px; font-size: 12px; background: rgba(168, 85, 247, 0.1); color: var(--secondary); border: 1px solid rgba(168, 85, 247, 0.2); font-weight: 600;">${a.title}</span>`).join('')}
           </div>
         </div>` : ''}
         
         <button class="btn glass" id="m-close" style="width: 100%; justify-content: center; height: 48px; font-weight: 700;">Закрыть</button>
      </div>
    `;
  } else if (type === 'participants') {
    const pList = getEventParticipants(data);
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 24px; font-family: var(--font-display);">Список участников</h2>
      <div style="display: flex; flex-direction: column; gap: 12px; max-height: 400px; overflow-y: auto; padding-right: 8px;" class="custom-scroll">
        ${pList.length > 0 ? pList.map(u => `
          <div class="glass" style="padding: 12px; border-radius: 12px; display: flex; align-items: center; justify-content: space-between; gap: 16px;">
            <div style="display: flex; align-items: center; gap: 12px; cursor: pointer;" onclick="showModal('userProfile', '${u.id}')">
              <img src="${u.avatar}" style="width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.1);">
              <div>
                <div style="font-weight: 600; font-size: 14px;">${u.name}</div>
                <div style="font-size: 11px; color: var(--text-dim);">${u.city}</div>
              </div>
            </div>
            ${u.eventsParticipated && u.eventsParticipated.includes(data) 
              ? `<span style="color: var(--primary); font-size: 11px; font-weight: bold;">Одобрен ✓</span>`
              : `<div style="display: flex; gap: 8px;">
                   <button class="btn btn-primary" onclick="confirmAttendance('${u.id}', '${data}')" style="padding: 6px 10px; border-radius: 8px;" title="Одобрить">✓</button>
                   <button class="btn glass" onclick="rejectAttendance('${u.id}', '${data}')" style="padding: 6px 10px; border-radius: 8px; color: #ff4d4d;" title="Отклонить">✕</button>
                 </div>`
            }
          </div>
        `).join('') : '<div style="text-align: center; color: var(--text-dim); padding: 40px 0;">Участников пока нет</div>'}
      </div>
      <button class="btn glass" id="m-close" style="width: 100%; justify-content: center; margin-top: 24px;">Закрыть</button>
    `;
  } else if (type === 'forgotPassword') {
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 24px; font-family: var(--font-display);">Восстановление пароля</h2>
      <p style="color: var(--text-dim); margin-bottom: 24px;">Введите ваш Email, и мы вышлем инструкцию по сбросу пароля.</p>
      <input type="email" class="glass" placeholder="Email" id="forgot-email" style="margin-bottom: 24px;">
      <div style="display: flex; gap: 12px;">
        <button class="btn glass" id="m-close" style="flex: 1; justify-content: center;">Отмена</button>
        <button class="btn btn-primary" id="m-send-reset" style="flex: 1; justify-content: center;">Отправить</button>
      </div>
    `;
    setTimeout(() => {
      document.getElementById('m-send-reset').onclick = () => {
        const val = document.getElementById('forgot-email').value;
        if (val.includes('@')) {
          showModal('forgotSuccess');
        }
      };
    }, 10);
  } else if (type === 'forgotSuccess') {
    contentModal.innerHTML = `
      <div style="text-align: center;">
        <div style="font-size: 48px; margin-bottom: 16px;">✉️</div>
        <h2 style="margin-bottom: 16px; font-family: var(--font-display);">Письмо отправлено</h2>
        <p style="color: var(--text-dim); margin-bottom: 24px;">Проверьте вашу почту для сброса пароля.</p>
        <button class="btn btn-primary" id="m-close" style="width: 100%; justify-content: center;">Отлично</button>
      </div>
    `;
  } else if (type === 'editProfile') {
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 32px; font-family: var(--font-display);">Настройки аккаунта</h2>
      <div style="display: flex; flex-direction: column; gap: 20px;">
        <input type="text" id="e-name" value="${user.name}" class="glass" placeholder="ФИО">
        <input type="email" id="e-email" value="${user.email || 'user@example.com'}" class="glass" placeholder="Email">
        <div id="e-city-container"></div>
        <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.1); margin: 8px 0;">
        <input type="password" id="e-old-pass" placeholder="Старый пароль (для подтверждения)" class="glass">
        <input type="password" id="e-new-pass" placeholder="Новый пароль (если хотите изменить)" class="glass">
        <div id="e-err" class="validation-msg" style="display: none; text-align: center; margin-top: 4px;"></div>
        <div style="display: flex; gap: 16px; margin-top: 16px;">
          <button class="btn btn-primary" style="flex: 1; justify-content: center;" id="e-save">Сохранить</button>
          <button class="btn glass" style="flex: 1; justify-content: center;" id="m-close">Отмена</button>
        </div>
      </div>
    `;
    renderCitySearch(contentModal.querySelector('#e-city-container'), user.city);
    contentModal.querySelector('#e-save').onclick = () => {
      const oldPass = document.getElementById('e-old-pass').value;
      const newPass = document.getElementById('e-new-pass').value;
      const err = contentModal.querySelector('#e-err');
      err.style.display = 'none';
      err.classList.remove('visible');

      // Simple mock check
      if (user.password && oldPass !== user.password) {
        err.innerText = "Старый пароль введен неверно!";
        err.style.display = 'block';
        setTimeout(() => err.classList.add('visible'), 10);
        return;
      }

      const updated = { 
        ...user, 
        name: document.getElementById('e-name').value, 
        email: document.getElementById('e-email').value,
        city: contentModal.querySelector('.city-input').value || user.city,
        password: newPass || user.password
      };
      localStorage.setItem('mp_user_session', JSON.stringify(updated));
      alert("Настройки успешно сохранены. На вашу почту отправлено уведомление.");
      window.location.reload();
    };
  } else if (type === 'changeAvatar') {
    const all = [...mockData.avatars.male, ...mockData.avatars.female];
    contentModal.innerHTML = `
      <h2 style="margin-bottom: 24px; font-family: var(--font-display);">Выберите облик</h2>
      <div class="avatar-grid">
        ${all.map(url => `<img src="${url}" class="avatar-option ${user.avatar === url ? 'selected' : ''}" data-url="${url}">`).join('')}
      </div>
      <button class="btn glass" style="width: 100%; margin-top: 24px;" id="m-close">Закрыть</button>
    `;
    contentModal.querySelectorAll('.avatar-option').forEach(img => {
      img.onclick = () => {
        const updated = { ...user, avatar: img.dataset.url };
        localStorage.setItem('mp_user_session', JSON.stringify(updated));
        window.location.reload();
      };
    });
  } else if (type === 'organizerProfile') {
    const user = getCurrentUser();
    const orgId = data || 'o1';
    let org = mockData.organizers.find(o => o.id === orgId);
    
    if (!org) {
        const users = getDBUsers();
        const found = users.find(u => u.id === orgId);
        if (found) {
            org = { id: found.id, name: found.name, title: 'Организатор платформы', avatar: found.avatar, eventsCount: 0, prizes: [], reviews: [] };
        } else {
            org = mockData.organizers[0];
        }
    }

    const orgEvents = getEvents().filter(e => e.organizerId === org.id);
    const reviews = getOrganizerReviews(org.id);
    const avatar = org.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${org.name}`;
    
    // Dynamic Rating Calculation
    const avgRating = reviews.length > 0 
      ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1) 
      : 'Не определен';
    
    // Prizes Info
    const displayPrizes = org.prizes && org.prizes.length > 0 && org.prizes[0] !== 'Будет определено' 
      ? org.prizes 
      : ['Нет информации'];

    contentModal.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 32px; max-height: 80vh; overflow-y: auto; width: 100%; max-width: 500px;" class="custom-scroll">
          <div style="text-align: center;">
            <img src="${avatar}" style="width: 100px; height: 100px; border-radius: 50%; margin: 0 auto 20px; border: 4px solid var(--primary); box-shadow: 0 10px 40px rgba(99,102,241,0.3);">
            <h2 style="margin-bottom: 4px; font-family: var(--font-display); font-size: 28px;">${org.name}</h2>
            <p style="color: var(--accent); font-size: 14px; font-weight: bold; text-transform: uppercase;">${org.title}</p>
          </div>
          
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
            <div class="glass" style="padding: 20px; border-radius: 16px; text-align: center;">
              <div style="font-weight: 800; font-size: 28px; color: var(--primary);">${orgEvents.length}</div>
              <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Мероприятий</div>
            </div>
            <div class="glass" style="padding: 20px; border-radius: 16px; text-align: center;">
              <div style="font-weight: 800; font-size: ${avgRating === 'Не определен' ? '14px' : '28px'}; color: #facc15;">${avgRating === 'Не определен' ? avgRating : avgRating + ' ★'}</div>
              <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase;">Рейтинг</div>
            </div>
          </div>

          <div>
             <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; margin-bottom: 16px;">📋 События</h4>
             <div style="display: flex; flex-direction: column; gap: 10px;">
               ${orgEvents.length ? orgEvents.map(e => `<div class="glass" style="padding: 12px; border-radius: 12px; font-size: 14px; background: ${e.finished ? 'rgba(255,255,255,0.02)' : 'rgba(99,102,241,0.05)'};">${e.title} <span style="font-size: 10px; opacity: 0.5; float: right;">${e.date}</span></div>`).join('') : '<p style="font-size: 12px; color: var(--text-muted); text-align: center;">Пока нет мероприятий</p>'}
             </div>
          </div>

          <div>
             <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; margin-bottom: 16px;">🎁 Награды</h4>
             <div style="display: flex; flex-wrap: wrap; gap: 8px;">
               ${displayPrizes.map(p => {
                 const isNoInfo = p === 'Нет информации';
                 return `<span style="padding: 6px 12px; border-radius: 8px; font-size: 11px; background: ${isNoInfo ? 'rgba(255,255,255,0.05)' : 'rgba(16, 185, 129, 0.1)'}; color: ${isNoInfo ? 'var(--text-dim)' : '#10b981'};">${p}</span>`;
               }).join('')}
             </div>
          </div>

          <div>
             <h4 style="font-size: 12px; color: var(--text-dim); text-transform: uppercase; margin-bottom: 20px;">💬 Отзывы участников</h4>
             <div style="display: flex; flex-direction: column; gap: 16px; margin-bottom: 24px;">
               ${reviews.length ? reviews.map(r => `
                 <div class="glass" style="padding: 16px; border-radius: 16px; position: relative;">
                   <div style="display: flex; justify-content: space-between; margin-bottom: 12px; align-items: center;">
                     <div style="display: flex; align-items: center; gap: 10px;">
                        <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=${r.user}" style="width: 32px; height: 32px; border-radius: 50%;">
                        <span style="font-size: 13px; font-weight: 700;">${r.user}</span>
                     </div>
                     ${r.userId === user.id ? `<button class="btn-del-rev" data-id="${r.id}" style="background: none; border: none; color: var(--accent); cursor: pointer; font-size: 16px;">×</button>` : ''}
                   </div>
                   <p style="font-size: 13px; color: var(--text-dim); margin-bottom: 10px;">${r.text}</p>
                   <div style="font-size: 10px; color: #facc15;">${'★'.repeat(r.rating)}</div>
                 </div>
               `).join('') : '<p style="font-size: 12px; color: var(--text-muted); text-align: center; margin-bottom: 20px;">Пока нет отзывов</p>'}
             </div>

             <div class="glass" style="padding: 20px; border-radius: 16px;">
               <textarea id="rev-text" class="glass" style="width: 100%; height: 60px; font-size: 13px; padding: 10px; margin-bottom: 12px;" placeholder="Ваш отзыв..."></textarea>
               <div style="display: flex; justify-content: space-between; align-items: center;">
                 <div id="rev-stars" style="display: flex; gap: 4px;">
                   ${[1, 2, 3, 4, 5].map(i => `<span style="cursor: pointer; font-size: 18px; color: var(--text-dim);" data-val="${i}">☆</span>`).join('')}
                 </div>
                 <button class="btn btn-primary" id="btn-send-review" style="padding: 6px 16px; font-size: 12px;">Отправить</button>
               </div>
             </div>
          </div>
          
          <button class="btn glass" id="m-close" style="width: 100%;">Закрыть</button>
      </div>
    `;
    
    setTimeout(() => {
        document.getElementById('m-close').onclick = () => closeModal();
        
        const starsContainer = document.getElementById('rev-stars');
        let selRate = 0;
        if (starsContainer) {
          starsContainer.querySelectorAll('span').forEach(s => {
              s.onclick = () => {
                  selRate = parseInt(s.dataset.val);
                  starsContainer.querySelectorAll('span').forEach((st, i) => {
                      st.innerHTML = i < selRate ? '★' : '☆';
                      st.style.color = i < selRate ? '#facc15' : 'var(--text-dim)';
                  });
              };
          });
        }
        
        const btnSend = document.getElementById('btn-send-review');
        if (btnSend) {
          btnSend.onclick = () => {
              const txt = document.getElementById('rev-text').value;
              if (!txt || selRate === 0) {
                  alert('Пожалуйста, напишите отзыв и выберите рейтинг.');
                  return;
              }
              addOrganizerReview(org.id, user.id, user.name, txt, selRate);
              showModal('organizerProfile', org.id); // Reload
          };
        }

        document.querySelectorAll('.btn-del-rev').forEach(btn => {
            btn.onclick = () => {
                deleteOrganizerReview(org.id, btn.dataset.id);
                showModal('organizerProfile', org.id);
            };
        });
    }, 100);
  }

  overlay.appendChild(contentModal);
  document.body.appendChild(overlay);

  const close = () => document.body.removeChild(overlay);
  contentModal.querySelector('#m-close').onclick = close;
  if (contentModal.querySelector('#m-save') && type === 'createEvent') {
    contentModal.querySelector('#m-save').onclick = () => {
      alert("Событие отправлено на модерацию!");
      close();
    };
  }
}

// --- Global Handlers ---

window.cancelEvent = (id) => {
  showConfirmModal('Вы уверены, что хотите отменить заявку на участие?', () => {
    const user = getCurrentUser();
    if (user && user.eventsRegistered) {
      user.eventsRegistered = user.eventsRegistered.filter(evId => evId !== id);
      localStorage.setItem('mp_user_session', JSON.stringify(user));
      const users = getDBUsers();
      const idx = users.findIndex(u => u.id === user.id);
      if (idx !== -1) { users[idx] = user; saveDBUsers(users); }
      addNotification(user.id, 'Заявка на мероприятие отменена.', 'info');
      renderProfile();
    }
  });
};

window.viewStats = (id, title) => showModal('eventStats', { id, title });
window.viewParticipants = (id) => showModal('participants', id);
window.finishEvent = (id) => showModal('finishEvent', id);
window.deleteAchievement = (id) => {
  showConfirmModal('Удалить достижение?', () => {
    deleteAchievement(getCurrentUser().id, id);
    renderProfile();
  });
};
window.downloadOrgReport = (dataURI, name) => {
  const link = document.createElement("a");
  link.download = name;
  link.href = dataURI;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
window.deleteOrgReport = (id) => {
  showConfirmModal('Удалить отчет?', () => {
    deleteOrgReport(getCurrentUser().id, id);
    renderOrganizerPage();
  });
};
window.rejectAttendance = (userId, eventId) => {
  showConfirmModal('Отклонить заявку участника?', () => {
    const users = getDBUsers();
    const uIdx = users.findIndex(u => u.id === userId);
    if (uIdx !== -1) {
      if (users[uIdx].eventsRegistered) {
        users[uIdx].eventsRegistered = users[uIdx].eventsRegistered.filter(id => id !== eventId);
        saveDBUsers(users);
        addNotification(userId, `Организатор отклонил вашу заявку на участие.`, 'system');
        showModal('participants', eventId);
      }
    }
  });
};
window.deleteEvent = (id) => {
  showConfirmModal('Удалить мероприятие безвозвратно?', () => {
     const events = getEvents().filter(e => e.id !== id);
     saveEvents(events);
     renderOrganizerPage();
  });
};

window.addUserAchievement = () => {
   showModal('addAchievement');
};

window.confirmAttendance = (userId, eventId) => {
   const event = getEvents().find(e => e.id === eventId);
   if (!event) return;
   const pts = calculateRating(event.points, event.complexity || 1.0);
   verifyParticipant(userId, eventId, pts);

   // Automated Achievement
   addAchievement(userId, { 
     title: 'Победитель мероприятия', 
     event: event.title, 
     date: new Date().toLocaleDateString('ru-RU') 
   });

   addNotification(userId, `Организатор подтвердил ваше участие в "${event.title}". +${pts} XP!`, 'points');
   showModal('participants', eventId);
};

init();
