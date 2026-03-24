const maleAvatars = Array.from({ length: 10 }, (_, i) => `https://api.dicebear.com/7.x/avataaars/svg?seed=m${i + 1}&mood=happy`);
const femaleAvatars = Array.from({ length: 10 }, (_, i) => `https://api.dicebear.com/7.x/avataaars/svg?seed=f${i + 1}&mood=happy`);

export const RUSSIAN_CITIES = [
  "Москва", "Санкт-Петербург", "Новосибирск", "Екатеринбург", "Казань", "Нижний Новгород",
  "Челябинск", "Самара", "Омск", "Ростов-на-Дону", "Уфа", "Красноярск", "Воронеж",
  "Пермь", "Волгоград", "Краснодар", "Саратов", "Тюмень", "Тольятти", "Ижевск",
  "Барнаул", "Ульяновск", "Иркутск", "Хабаровск", "Махачкала", "Владивосток",
  "Ярославль", "Оренбург", "Томск", "Кемерово", "Рязань", "Набережные Челны",
  "Астрахань", "Пенза", "Киров", "Липецк", "Чебоксары", "Балашиха", "Курск",
  "Севастополь", "Сочи", "Ставрополь", "Улан-Удэ", "Тверь", "Магнитогорск",
  "Иваново", "Брянск", "Белгород", "Сургут", "Владимир", "Архангельск", "Чита",
  "Калуга", "Смоленск", "Саранск", "Череповец", "Курган", "Орёл", "Вологда",
  "Владикавказ", "Подольск", "Грозный", "Мурманск", "Тамбов", "Петрозаводск",
  "Стерлитамак", "Нижневартовск", "Кострома", "Новороссийск", "Йошкар-Ола"
].sort();

const NAMES = ['Александр', 'Мария', 'Дмитрий', 'Анна', 'Сергей', 'Екатерина', 'Алексей', 'Елена', 'Иван', 'Светлана', 'Павел', 'Виктория', 'Михаил', 'Ольга', 'Артём', 'Полина', 'Никита', 'Кристина', 'Максим', 'Наталья'];
const SURNAMES = ['Соколов', 'Иванова', 'Петров', 'Кузнецова', 'Морозов', 'Смирнова', 'Попов', 'Васильева', 'Мельников', 'Зайцева', 'Новиков', 'Волкова', 'Козлов', 'Лебедева', 'Федоров', 'Егорова'];
const DIRECTIONS = ['IT', 'Медиа', 'Социальное проектирование', 'Управление', 'Экология'];

function seededRandom(seed) {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

const allMockWinnerIds = new Set();

export const mockData = {
  logo: '/logo.png',
  avatars: { male: maleAvatars, female: femaleAvatars },
  organizers: [
    { id: 'o1', name: 'Агентство молодежных инициатив', title: 'Эксперт-куратор', eventsCount: 15, trustRating: 4.8, prizes: ['Стажировка в ГосДуме', 'Сертификат Skillbox'], reviews: [
        { id: 1, userId: 'ul1', user: 'Александр Соколов', text: 'Очень полезный фидбек по проектам.', rating: 5, date: '2026-03-20' }
    ]},
    { id: 'o2', name: 'Минцифры', title: 'Технологический партнер', eventsCount: 42, trustRating: 4.9, prizes: ['Грант 500к', 'Ноутбук MAIBENBEN', 'Подписка на сервисы'], reviews: [
        { id: 2, userId: 'ul4', user: 'Анна Васильева', text: 'Техническая поддержка на высоте.', rating: 5, date: '2026-03-21' }
    ]},
    { id: 'o3', name: 'Молодежный Парламент', title: 'Дирекция молодежной активности', eventsCount: 88, trustRating: 4.7, prizes: ['Мерч МП', 'Билеты на Форум'], reviews: [
        { id: 3, userId: 'ul2', user: 'Мария Иванова', text: 'Всегда крутая атмосфера.', rating: 5, date: '2026-03-22' }
    ]}
  ],
  events: [
    { id: 'e1', title: 'Региональный Форум "Лидер"', date: '2026-04-15', description: 'Развитие лидерских качеств и командная работа в молодежной среде.', points: 200, organizer: 'Агентство молодежных инициатив', organizerId: 'o1', category: 'Социальное проектирование', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e1', complexity: 1.2, bonuses: ['Сертификат'] },
    { id: 'e2', title: 'IT-Марафон: Веб-технологии', date: '2026-04-20', description: 'Хакатон по разработке современных веб-сервисов для города.', points: 350, organizer: 'Минцифры', organizerId: 'o2', category: 'IT', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e2', complexity: 1.5, bonuses: ['Грант'] },
    { id: 'e3', title: 'Медиа-фест "Голос"', date: '2026-05-02', description: 'Интенсив по созданию контента и продвижению личных брендов.', points: 150, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Медиа', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e3', complexity: 1.0, bonuses: ['Мерч'] },
    { id: 'e4', title: 'Эко-Проект "Ясный Остров"', date: '2026-05-15', description: 'Экологическая инициатива с внедрением умных систем сортировки мусора.', points: 180, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Экология', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e4', complexity: 1.1, bonuses: ['Мерч'] },
    { id: 'e5', title: 'Школа эффективного управления', date: '2026-06-10', description: 'Курс по менеджменту для начинающих руководителей НКО.', points: 220, organizer: 'Агентство молодежных инициатив', organizerId: 'o1', category: 'Управление', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e5', complexity: 1.2, bonuses: ['Курс'] },
    { id: 'e6', title: 'Киберспорт: Кубок МП', date: '2026-06-25', description: 'Межрегиональный турнир по Dota 2 с призовым фондом от партнеров.', points: 400, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'IT', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e6', complexity: 1.3, bonuses: ['Кубок'] },
    { id: 'e7', title: 'Национальный Фестиваль', date: '2026-07-05', description: 'Культурный обмен и мастер-классы по народному творчеству.', points: 120, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Социальное проектирование', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e7', complexity: 0.9, bonuses: ['Сувенир'] },
    { id: 'e8', title: 'Конференция "Будущее IT"', date: '2026-07-20', description: 'Обсуждение трендов ИИ и нейросетей в образовании.', points: 300, organizer: 'Минцифры', organizerId: 'o2', category: 'IT', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=e8', complexity: 1.4, bonuses: ['Призы'] },

    { id: 'c1', title: 'Зимний Форум Лидеров', date: '2026-02-15', points: 200, organizer: 'Агентство молодежных инициатив', organizerId: 'o1', category: 'Управление', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=c1', finished: true, winners: [], description: 'Итоговый форум 2025 года.' },
    { id: 'c2', title: 'Всероссийская IT-Олимпиада', date: '2026-01-20', points: 300, organizer: 'Минцифры', organizerId: 'o2', category: 'IT', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=c2', finished: true, winners: [], description: 'Соревнование по спортивному программированию.' },
    { id: 'c3', title: 'Проект "Помощь Рядом"', date: '2025-11-20', points: 250, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Социальное проектирование', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=c3', finished: true, winners: [], description: 'Благотворительный марафон.' },
    { id: 'c4', title: 'Медиа-Хакатон "Объектив"', date: '2025-10-10', points: 150, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Медиа', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=c4', finished: true, winners: [], description: 'Создание социального контента.' },
    { id: 'c5', title: 'Большой Эко-Сбор 2025', date: '2025-09-05', points: 100, organizer: 'Молодежный Парламент', organizerId: 'o3', category: 'Экология', image: 'https://api.dicebear.com/7.x/shapes/svg?seed=c5', finished: true, winners: [], description: 'Очистка прибрежной зоны.' }
  ],
  leaderboard: Array.from({ length: 100 }, (_, i) => {
    const nameIdx = Math.floor(seededRandom(i * 7 + 3) * NAMES.length);
    const surnameIdx = Math.floor(seededRandom(i * 11 + 5) * SURNAMES.length);
    const userId = 'ul' + (i + 1);
    let pts = 0;
    let parts = [];
    if (i < 10) {
      if (i === 0) { pts = 1200; parts = ['c1', 'c2', 'c3', 'c4', 'c5']; }
      else if (i === 1) { pts = 1000; parts = ['c1', 'c2', 'c3', 'c4']; }
      else if (i === 2) { pts = 850; parts = ['c1', 'c2', 'c3']; }
      else if (i === 3) { pts = 700; parts = ['c2', 'c4', 'c5']; }
      else if (i === 4) { pts = 600; parts = ['c1', 'c3']; }
      else if (i === 5) { pts = 450; parts = ['c2', 'c5']; }
      else if (i === 6) { pts = 350; parts = ['c3']; }
      else if (i === 7) { pts = 300; parts = ['c4']; }
      else if (i === 8) { pts = 200; parts = ['c5']; }
      else if (i === 9) { pts = 150; parts = ['c1']; }
    }
    parts.forEach(pId => allMockWinnerIds.add(`${pId}|${userId}`));
    return { id: userId, name: NAMES[nameIdx] + ' ' + SURNAMES[surnameIdx], points: pts, city: RUSSIAN_CITIES[Math.floor(seededRandom(i)*20)], direction: DIRECTIONS[Math.floor(seededRandom(i+1)*5)], rank: i < 10 ? i+1 : '-', eventsParticipated: parts };
  })
};

mockData.events.forEach(e => {
  if (e.finished) {
    e.winners = [];
    allMockWinnerIds.forEach(val => {
      const [eId, uId] = val.split('|');
      if (eId === e.id) e.winners.push(uId);
    });
  }
});

export function getEvents() {
  let db = localStorage.getItem('mp_events_v10');
  if (!db) {
    const init = mockData.events.map(e => ({ ...e, status: 'approved', description: e.description || 'Нет описания' }));
    localStorage.removeItem('mp_events_v9');
    localStorage.setItem('mp_events_v10', JSON.stringify(init));
    return init;
  }
  return JSON.parse(db);
}
export function saveEvents(events) { localStorage.setItem('mp_events_v10', JSON.stringify(events)); }
export function getNotifications(userId) {
  let db = localStorage.getItem('mp_notifs_' + userId);
  return db ? JSON.parse(db) : [];
}
export function addNotification(userId, text, type = 'system') {
  let notifs = getNotifications(userId);
  const now = new Date();
  notifs.unshift({ id: Date.now(), text, date: `${now.toLocaleDateString()}, ${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`, type });
  localStorage.setItem('mp_notifs_' + userId, JSON.stringify(notifs));
  window.dispatchEvent(new Event('mp_notifications_updated'));
}
export function getSettings() {
  let db = localStorage.getItem('mp_settings');
  if (!db) {
    const init = { weights: { 'IT': 1.5, 'Медиа': 1.0, 'Социальное проектирование': 1.2, 'Управление': 1.4, 'Экология': 1.1 } };
    localStorage.setItem('mp_settings', JSON.stringify(init));
    return init;
  }
  return JSON.parse(db);
}
export function saveSettings(settings) { localStorage.setItem('mp_settings', JSON.stringify(settings)); }
export function trackView(eventId) {
  let views = JSON.parse(localStorage.getItem('mp_event_views') || '{}');
  views[eventId] = (views[eventId] || 0) + 1;
  localStorage.setItem('mp_event_views', JSON.stringify(views));
}
export function getViews(eventId) {
  let views = JSON.parse(localStorage.getItem('mp_event_views') || '{}');
  return views[eventId] || 0;
}
export function getAchievements(userId) {
  let db = localStorage.getItem('mp_achievements_' + userId);
  return db ? JSON.parse(db) : [];
}
export function addAchievement(userId, achievement) {
  let list = getAchievements(userId);
  list.push({ ...achievement, id: Date.now(), date: new Date().toLocaleDateString('ru-RU') });
  localStorage.setItem('mp_achievements_' + userId, JSON.stringify(list));
}
export function deleteAchievement(userId, achievementId) {
  let list = getAchievements(userId);
  list = list.filter(a => String(a.id) !== String(achievementId));
  localStorage.setItem('mp_achievements_' + userId, JSON.stringify(list));
}
export function getOrgReports(userId) {
  let db = localStorage.getItem('mp_org_reports_' + userId);
  return db ? JSON.parse(db) : [];
}
export function addOrgReport(userId, report) {
  let list = getOrgReports(userId);
  list.push({ ...report, id: Date.now(), date: new Date().toLocaleDateString('ru-RU') });
  localStorage.setItem('mp_org_reports_' + userId, JSON.stringify(list));
}
export function deleteOrgReport(userId, reportId) {
  let list = getOrgReports(userId);
  list = list.filter(r => String(r.id) !== String(reportId));
  localStorage.setItem('mp_org_reports_' + userId, JSON.stringify(list));
}
export function getOrganizerReviews(orgId) {
    let key = 'mp_org_reviews_' + orgId;
    let reviews = localStorage.getItem(key);
    if (!reviews) {
        const org = mockData.organizers.find(o => o.id === orgId);
        return org ? org.reviews : [];
    }
    return JSON.parse(reviews);
}
export function addOrganizerReview(orgId, review) {
    let reviews = getOrganizerReviews(orgId);
    reviews.unshift({ ...review, id: Date.now(), date: new Date().toLocaleDateString('ru-RU') });
    localStorage.setItem('mp_org_reviews_' + orgId, JSON.stringify(reviews));
}
export function deleteOrganizerReview(orgId, reviewId) {
    let reviews = getOrganizerReviews(orgId);
    reviews = reviews.filter(r => String(r.id) !== String(reviewId));
    localStorage.setItem('mp_org_reviews_' + orgId, JSON.stringify(reviews));
}
