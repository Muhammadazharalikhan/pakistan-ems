// ─── PAKISTAN EMS - MAIN JS ───────────────────────────────────
const API = 'http://localhost:5000/api/v1';

// ── State ──
const State = {
  token: localStorage.getItem('ems_token'),
  user:  JSON.parse(localStorage.getItem('ems_user') || 'null'),
  lang:  localStorage.getItem('ems_lang') || 'en',
};

// ── API Helper ──
const api = {
  async request(method, endpoint, data = null, isForm = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (State.token) headers['Authorization'] = `Bearer ${State.token}`;
    const opts = { method, headers, credentials: 'include' };
    if (data && !isForm) opts.body = JSON.stringify(data);
    if (data && isForm)  { delete headers['Content-Type']; opts.body = data; }
    try {
      const res = await fetch(`${API}${endpoint}`, opts);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Request failed');
      return json;
    } catch (err) {
      throw err;
    }
  },
  get:    (ep)       => api.request('GET',    ep),
  post:   (ep, data, isForm) => api.request('POST',   ep, data, isForm),
  patch:  (ep, data) => api.request('PATCH',  ep, data),
  delete: (ep)       => api.request('DELETE', ep),
};

// ── Auth helpers ──
const Auth = {
  isLoggedIn: () => !!State.token,
  setSession(token, user) {
    State.token = token; State.user = user;
    localStorage.setItem('ems_token', token);
    localStorage.setItem('ems_user', JSON.stringify(user));
  },
  clearSession() {
    State.token = null; State.user = null;
    localStorage.removeItem('ems_token');
    localStorage.removeItem('ems_user');
  },
  redirectIfNotAuth(redirectTo = '../pages/login.html') {
    if (!State.token) { window.location.href = redirectTo; return true; }
    return false;
  },
  redirectIfAuth(redirectTo = null) {
    if (!State.token) return;
    const role = State.user?.role;
    const map = {
      ADMIN: '../pages/admin-dashboard.html',
      VOTER: '../pages/voter-dashboard.html',
      CANDIDATE: '../pages/candidate-dashboard.html',
      RETURNING_OFFICER: '../pages/ro-dashboard.html',
    };
    window.location.href = redirectTo || map[role] || '../index.html';
  },
};

// ── Toast notifications ──
const Toast = {
  container: null,
  init() {
    this.container = document.createElement('div');
    this.container.id = 'toast-container';
    this.container.style.cssText = 'position:fixed;top:90px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;';
    document.body.appendChild(this.container);
  },
  show(message, type = 'info', duration = 4000) {
    if (!this.container) this.init();
    const colors = { success:'#27ae60', error:'#c0392b', warning:'#e67e22', info:'#2980b9' };
    const icons  = { success:'✅', error:'❌', warning:'⚠️', info:'ℹ️' };
    const toast = document.createElement('div');
    toast.style.cssText = `background:${colors[type]};color:#fff;padding:14px 18px;border-radius:10px;
      font-size:.875rem;font-weight:500;display:flex;align-items:center;gap:10px;max-width:360px;
      box-shadow:0 8px 24px rgba(0,0,0,.2);animation:fadeInUp .3s ease;cursor:pointer;`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    toast.onclick = () => toast.remove();
    this.container.appendChild(toast);
    setTimeout(() => toast.remove(), duration);
  },
  success: (m) => Toast.show(m, 'success'),
  error:   (m) => Toast.show(m, 'error'),
  warning: (m) => Toast.show(m, 'warning'),
  info:    (m) => Toast.show(m, 'info'),
};

// ── Loader ──
const Loader = {
  show(btn) {
    btn._text = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Loading...';
  },
  hide(btn) {
    btn.disabled = false;
    btn.innerHTML = btn._text;
  },
};

// ── Navbar ──
function initNavbar() {
  const navbar = document.getElementById('navbar');
  const hamburger = document.getElementById('navHamburger');
  const navLinks  = document.getElementById('navLinks');

  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 50);
    });
  }
  if (hamburger && navLinks) {
    hamburger.onclick = () => navLinks.classList.toggle('open');
  }

  // Update nav for logged-in user
  const actions = document.querySelector('.nav-actions');
  if (actions && Auth.isLoggedIn() && State.user) {
    const role = State.user.role;
    const dashMap = {
      ADMIN: 'pages/admin-dashboard.html',
      VOTER: 'pages/voter-dashboard.html',
      CANDIDATE: 'pages/candidate-dashboard.html',
      RETURNING_OFFICER: 'pages/ro-dashboard.html',
    };
    actions.innerHTML = `
      <button class="lang-toggle" id="langToggle">اردو / EN</button>
      <a href="${dashMap[role] || '#'}" class="btn btn-outline">Dashboard</a>
      <button class="btn btn-primary" id="logoutBtn">Logout | لاگ آؤٹ</button>
    `;
    document.getElementById('logoutBtn')?.addEventListener('click', logout);
  }

  // Language toggle
  document.getElementById('langToggle')?.addEventListener('click', toggleLang);
}

// ── Language Toggle ──
function toggleLang() {
  State.lang = State.lang === 'en' ? 'ur' : 'en';
  localStorage.setItem('ems_lang', State.lang);
  document.documentElement.lang = State.lang;
  document.documentElement.dir  = State.lang === 'ur' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-en]').forEach(el => {
    el.textContent = State.lang === 'ur' ? el.dataset.ur : el.dataset.en;
  });
}

// ── Logout ──
async function logout() {
  try { await api.post('/auth/logout'); } catch (_) {}
  Auth.clearSession();
  Toast.success('Logged out successfully. خوش آمدید!');
  setTimeout(() => window.location.href = '/index.html', 1000);
}

// ── Counter animation ──
function animateCounters() {
  document.querySelectorAll('.stat-number[data-target]').forEach(el => {
    const target = parseInt(el.dataset.target);
    const duration = 2000;
    const step = target / (duration / 16);
    let current = 0;
    const timer = setInterval(() => {
      current = Math.min(current + step, target);
      el.textContent = Math.floor(current).toLocaleString();
      if (current >= target) clearInterval(timer);
    }, 16);
  });
}

// ── Intersection Observer for animations ──
function initScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.style.animationDelay = e.target.dataset.delay ? `${e.target.dataset.delay}ms` : '0ms';
        e.target.classList.add('fade-in-up');
        observer.unobserve(e.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.action-card,.security-card,.news-card,.timeline-item').forEach(el => {
    el.style.opacity = '0';
    observer.observe(el);
  });
}

// ── Hero particles ──
function initParticles() {
  const container = document.getElementById('heroParticles');
  if (!container) return;
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.style.cssText = `
      position:absolute;
      width:${2 + Math.random() * 4}px;
      height:${2 + Math.random() * 4}px;
      background:rgba(255,255,255,${0.05 + Math.random() * 0.15});
      border-radius:50%;
      left:${Math.random() * 100}%;
      top:${Math.random() * 100}%;
      animation:float ${4 + Math.random() * 6}s ease-in-out infinite;
      animation-delay:${Math.random() * 4}s;
    `;
    container.appendChild(p);
  }
}

// ── Form validation helper ──
function validateForm(formEl) {
  let valid = true;
  formEl.querySelectorAll('[required]').forEach(el => {
    const errEl = formEl.querySelector(`[data-error="${el.name}"]`);
    if (!el.value.trim()) {
      el.classList.add('error');
      if (errEl) errEl.textContent = 'This field is required';
      valid = false;
    } else {
      el.classList.remove('error');
      if (errEl) errEl.textContent = '';
    }
  });
  return valid;
}

// ── CNIC formatter ──
function formatCNIC(input) {
  input.addEventListener('input', () => {
    let v = input.value.replace(/\D/g, '');
    if (v.length > 5)  v = v.slice(0,5) + '-' + v.slice(5);
    if (v.length > 13) v = v.slice(0,13) + '-' + v.slice(13);
    if (v.length > 15) v = v.slice(0,15);
    input.value = v;
  });
}

// ── Phone formatter ──
function formatPhone(input) {
  input.addEventListener('input', () => {
    let v = input.value.replace(/[^\d+]/g, '');
    input.value = v.slice(0, 13);
  });
}

// ── Password strength ──
function checkPasswordStrength(password) {
  let score = 0;
  if (password.length >= 8)  score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/\d/.test(password))    score++;
  if (/[@$!%*?&]/.test(password)) score++;
  const labels = ['','Very Weak','Weak','Fair','Strong','Very Strong'];
  const colors = ['','#c0392b','#e67e22','#f7dc6f','#27ae60','#1a7a46'];
  return { score, label: labels[score], color: colors[score] };
}

// ── Date helper ──
const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-PK', { day:'numeric', month:'short', year:'numeric' }) : '—';
const formatDateTime = (d) => d ? new Date(d).toLocaleString('en-PK') : '—';

// ── Init ──
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initScrollAnimations();
  initParticles();
  Toast.init();

  // Counter start when hero visible
  const heroStats = document.querySelector('.hero-stats');
  if (heroStats) {
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { animateCounters(); obs.disconnect(); } });
    obs.observe(heroStats);
  }

  // Apply saved language
  if (State.lang === 'ur') toggleLang();
});

// Exports for other scripts
window.EMS = { api, Auth, Toast, Loader, State, formatDate, formatDateTime, validateForm, formatCNIC, formatPhone, checkPasswordStrength };
