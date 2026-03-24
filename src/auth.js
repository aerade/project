/**
 * Simple MOCK Auth System
 */
export const ROLES = {
  PARTICIPANT: 'participant',
  ORGANIZER: 'organizer',
  OBSERVER: 'observer',
  ADMIN: 'admin'
};

const STORAGE_KEY = 'mp_user_session';
const DB_USERS_KEY = 'mp_users_db';

export function saveDBUsers(users) {
  localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
}

export function getDBUsers() {
  let usersStr = localStorage.getItem(DB_USERS_KEY);
  let users = usersStr ? JSON.parse(usersStr) : [];
  
  if (users.length === 0 && !usersStr) {
      users = [
          { 
              id: 'u_admin', 
              name: 'Администратор', 
              email: 'admin@mp.ru', 
              password: 'admin', 
              role: ROLES.ORGANIZER, 
              city: 'Москва', 
              direction: 'Общее управление', 
              points: '-', 
              rank: '-', 
              avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Admin' 
          }
      ];
  }

  // Force inject owner account if missing
  if (!users.find(u => u.email === 'owner@mp.ru')) {
      users.push({ 
          id: 'u_owner', 
          name: 'Владелец (Руководство)', 
          email: 'owner@mp.ru', 
          password: 'owner', 
          role: ROLES.ADMIN, 
          city: 'Москва', 
          direction: 'Общее управление', 
          points: '-', 
          rank: '-', 
          avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Owner' 
      });
      localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
  } else if (!usersStr) {
      localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
  }

  // Migration for existing admins/organizers to dash
  let migrated = false;
  users.forEach(u => {
    if ((u.role === ROLES.ADMIN || u.role === ROLES.ORGANIZER) && u.points !== '-') {
      u.points = '-';
      u.rank = '-';
      migrated = true;
    }
  });
  if (migrated) {
    localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
  }
  
  return users;
}

export function getCurrentUser() {
  const sessionStr = localStorage.getItem(STORAGE_KEY);
  if (!sessionStr) return null;
  const session = JSON.parse(sessionStr);
  const users = getDBUsers();
  const freshUser = users.find(u => u.id === session.id);
  if (freshUser) {
    // Merge session-only changes (like avatar) back into DB
    if (session.avatar && session.avatar !== freshUser.avatar) {
      freshUser.avatar = session.avatar;
      const idx = users.findIndex(u => u.id === session.id);
      if (idx !== -1) { users[idx] = freshUser; saveDBUsers(users); }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(freshUser));
    return freshUser;
  }
  return session;
}

export function login(username, password) {
  const users = getDBUsers();
  const user = users.find(u => (u.email && u.email.toLowerCase() === username.toLowerCase() || u.name && u.name.toLowerCase() === username.toLowerCase()) && u.password === password);
  
  if (!user) {
      throw new Error('Неверный логин или пароль!');
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  return user;
}

export function logout() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

export const signup = (userData) => {
  const users = getDBUsers();
  if (users.find(u => u.email && u.email.toLowerCase() === userData.email.toLowerCase())) {
      throw new Error('Пользователь с таким email уже существует!');
  }

  const newUser = {
    ...userData,
    id: 'u' + Date.now(),
    points: 0,
    rank: '-',
    city: userData.city || 'Не указан',
    direction: userData.direction || 'Направление не выбрано',
    avatar: userData.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + userData.name,
    role: userData.requestedRole === 'organizer' ? 'pending_organizer' : ROLES.PARTICIPANT,
    eventsRegistered: [],
    eventsParticipated: []
  };
  
  users.push(newUser);
  localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
  return newUser;
};

export function isAuthenticated() {
  return !!getCurrentUser();
}

export function hasRole(requiredRoles) {
  const user = getCurrentUser();
  if (!user) return false;
  return requiredRoles.includes(user.role);
}

export function getPendingOrganizers() {
  return getDBUsers().filter(u => u.role === 'pending_organizer');
}

export function approveOrganizer(id) {
  let users = getDBUsers();
  let u = users.find(u => u.id === id);
  if (u) {
    u.role = ROLES.ORGANIZER;
    u.points = '-';
    u.rank = '-';
    localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
    return true;
  }
  return false;
}

export function rejectOrganizer(id) {
  let users = getDBUsers();
  let u = users.find(u => u.id === id);
  if (u) {
    u.role = ROLES.PARTICIPANT;
    saveDBUsers(users);
    return true;
  }
  return false;
}
export function getEventParticipants(eventId) {
    const users = getDBUsers();
    return users.filter(u => 
        (u.eventsRegistered && u.eventsRegistered.includes(eventId)) ||
        (u.eventsParticipated && u.eventsParticipated.includes(eventId))
    );
}

export function verifyParticipant(userId, eventId, pointsToAward) {
    const users = getDBUsers();
    const userIndex = users.findIndex(u => u.id === userId);
    if (userIndex === -1) return;

    const user = users[userIndex];
    
    // Move from registered to participated
    if (user.eventsRegistered) {
        user.eventsRegistered = user.eventsRegistered.filter(id => id !== eventId);
    }
    if (!user.eventsParticipated) user.eventsParticipated = [];
    if (!user.eventsParticipated.includes(eventId)) {
        user.eventsParticipated.push(eventId);
        user.points = (user.points || 0) + Math.round(pointsToAward);
    }

    users[userIndex] = user;
    saveDBUsers(users);
    
    // Update session if it's the current user
    const session = getCurrentUser();
    if (session && session.id === userId) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    }
}
