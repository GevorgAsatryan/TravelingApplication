/* Traveling Application: front-end logic
 * Talks to the ClientController endpoints on the same origin:
 *   /Client/Register, /Client/Login, /Client/Weather, /Client/Exchange,
 *   /Client/Book Hotel (auth), /Client/Book Flight (auth),
 *   /Client/Popular Food, /Client/Additional Information
 * The API returns plain text, so each response is parsed into cards below.
 */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
  const fmtNum = (n) => (Number.isFinite(n) ? n.toLocaleString() : '-');

  const COUNTRIES = ['Albania', 'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Belgium', 'Brazil', 'Bulgaria', 'Canada', 'Chile', 'China', 'Colombia', 'Croatia', 'Cyprus', 'Czechia', 'Denmark', 'Egypt', 'Estonia', 'Finland', 'France', 'Georgia', 'Germany', 'Greece', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Ireland', 'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan', 'Kenya', 'Latvia', 'Lithuania', 'Malaysia', 'Malta', 'Mexico', 'Morocco', 'Netherlands', 'New Zealand', 'Norway', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Romania', 'Russia', 'Serbia', 'Singapore', 'Slovakia', 'Slovenia', 'South Africa', 'South Korea', 'Spain', 'Sweden', 'Switzerland', 'Thailand', 'Tunisia', 'Turkey', 'Ukraine', 'United Kingdom', 'United States', 'Uruguay', 'Vietnam'];
  // TheMealDB filters by nationality ("Italian"), not by country name.
  const CUISINES = ['American', 'British', 'Canadian', 'Chinese', 'Croatian', 'Dutch', 'Egyptian', 'Filipino', 'French', 'Greek', 'Indian', 'Irish', 'Italian', 'Jamaican', 'Japanese', 'Kenyan', 'Malaysian', 'Mexican', 'Moroccan', 'Polish', 'Portuguese', 'Russian', 'Spanish', 'Thai', 'Tunisian', 'Turkish', 'Ukrainian', 'Uruguayan', 'Vietnamese'];
  const COUNTRY_TO_CUISINE = { 'united states': 'American', usa: 'American', 'united kingdom': 'British', uk: 'British', england: 'British', canada: 'Canadian', china: 'Chinese', croatia: 'Croatian', netherlands: 'Dutch', egypt: 'Egyptian', philippines: 'Filipino', france: 'French', greece: 'Greek', india: 'Indian', ireland: 'Irish', italy: 'Italian', jamaica: 'Jamaican', japan: 'Japanese', kenya: 'Kenyan', malaysia: 'Malaysian', mexico: 'Mexican', morocco: 'Moroccan', poland: 'Polish', portugal: 'Portuguese', russia: 'Russian', spain: 'Spanish', thailand: 'Thai', tunisia: 'Tunisian', turkey: 'Turkish', ukraine: 'Ukrainian', uruguay: 'Uruguayan', vietnam: 'Vietnamese' };
  const CURRENCIES = ['USD', 'EUR', 'GBP', 'AMD', 'GEL', 'RUB', 'TRY', 'AED', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'MXN', 'BRL', 'ZAR', 'KRW', 'SGD', 'THB', 'EGP', 'MAD', 'ILS', 'UAH'];

  /* ---------- state: session ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('ta.session') || 'null'); } catch { return null; } },
    set(v) { try { v ? localStorage.setItem('ta.session', JSON.stringify(v)) : localStorage.removeItem('ta.session'); } catch { /* storage unavailable */ } },
  };
  let session = store.get();
  let afterAuth = null;

  const jwtExpiry = (t) => {
    try {
      const b64 = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return (JSON.parse(atob(b64)).exp || 0) * 1000;
    } catch { return 0; }
  };
  const isSignedIn = () => {
    if (session) {
      const exp = jwtExpiry(session.token);
      if (exp && exp < Date.now()) { session = null; store.set(null); }
    }
    return !!session;
  };

  /* ---------- API ---------- */
  class ApiError extends Error {
    constructor(message, status = 0, details = []) { super(message); this.status = status; this.details = details; }
  }

  function extractErrors(text, status) {
    try {
      const j = JSON.parse(text);
      if (Array.isArray(j)) return j.map((e) => e.description || e.message || String(e));
      if (j && j.errors && typeof j.errors === 'object') return Object.values(j.errors).flat().map(String);
      if (j && j.message) return [j.message];
      if (j && j.title) return [j.title];
    } catch { /* plain text */ }
    return [text || `Request failed (${status})`];
  }

  async function api(route, params = {}, { auth = false } = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) qs.append(k, v);
    const headers = {};
    if (auth && isSignedIn()) headers.Authorization = `Bearer ${session.token}`;

    let res;
    try {
      res = await fetch(`/Client/${encodeURIComponent(route)}?${qs}`, { headers });
    } catch {
      throw new ApiError('Cannot reach the server. Make sure TravelingApplication and its services are running.');
    }
    const text = (await res.text()).trim();
    if (res.status === 401) throw new ApiError('Please sign in to continue.', 401);
    if (!res.ok) {
      const errs = extractErrors(text, res.status);
      throw new ApiError(errs[0], res.status, errs);
    }
    return text;
  }

  /* ---------- UI utilities ---------- */
  function toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 3800);
  }

  const skeleton = (n = 1) => Array.from({ length: n }, () => '<div class="skeleton"></div>').join('');
  const errorCard = (msg, details = []) =>
    `<div class="error-card" role="alert"><span aria-hidden="true">⚠️</span><div>${esc(msg)}${details.length > 1 ? `<ul>${details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}</div></div>`;
  const emptyCard = (msg) => `<div class="empty-card">${esc(msg)}</div>`;

  function setBusy(form, busy) {
    const btn = $('button[type="submit"]', form);
    if (!btn) return;
    if (busy) { btn.dataset.label = btn.textContent; btn.innerHTML = '<span class="spin"></span> Working...'; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
    btn.disabled = busy;
    btn.setAttribute('aria-busy', String(busy));
  }

  function validate(form) {
    let firstBad = null;
    $$('input[required]', form).forEach((input) => {
      const bad = !input.value.trim() || !input.checkValidity();
      input.setAttribute('aria-invalid', String(bad));
      if (bad && !firstBad) firstBad = input;
    });
    if (firstBad) { firstBad.focus(); return false; }
    return true;
  }
  document.addEventListener('input', (e) => { if (e.target.matches('input[aria-invalid="true"]')) e.target.setAttribute('aria-invalid', 'false'); });

  /* ---------- auth UI ---------- */
  function renderAuth() {
    const area = $('#authArea');
    const signed = isSignedIn();
    document.body.classList.toggle('signed-in', signed);
    $$('[data-auth-notice]').forEach((n) => { n.hidden = signed; });
    if (signed) {
      const name = session.email || 'Traveller';
      area.innerHTML = `<span class="user-chip"><span class="avatar">${esc(name[0])}</span><span class="name">${esc(name)}</span></span><button class="btn ghost" type="button" id="signOutBtn" style="height:40px">Sign out</button>`;
      $('#signOutBtn').addEventListener('click', () => { session = null; store.set(null); renderAuth(); toast('Signed out'); });
    } else {
      area.innerHTML = '<button class="btn ghost" type="button" id="signInBtn" style="height:40px">Sign in</button>';
      $('#signInBtn').addEventListener('click', () => openAuth());
    }
  }

  const authDialog = $('#authDialog');
  function setAuthMode(mode) {
    const login = mode === 'login';
    $('#loginForm').hidden = !login;
    $('#registerForm').hidden = login;
    $('#seg-login').setAttribute('aria-selected', String(login));
    $('#seg-register').setAttribute('aria-selected', String(!login));
    $('#authTitle').textContent = login ? 'Welcome back' : 'Create your account';
    $$('[data-auth-error]').forEach((p) => { p.hidden = true; });
  }
  function openAuth(next = null, mode = 'login') {
    afterAuth = next;
    setAuthMode(mode);
    if (!authDialog.open) authDialog.showModal();
    $(mode === 'login' ? '#loginForm input' : '#registerForm input').focus();
  }
  const showAuthError = (form, msg) => { const p = $('[data-auth-error]', form); p.textContent = msg; p.hidden = false; };

  async function doLogin(email, password) {
    const text = await api('Login', { Email: email, Password: password });
    const token = (text.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/) || [])[0];
    if (!token) throw new ApiError(/invalid/i.test(text) ? 'Invalid email or password.' : text);
    session = { token, email };
    store.set(session);
    renderAuth();
  }
  function finishAuth(message) {
    authDialog.close();
    toast(message);
    const next = afterAuth; afterAuth = null;
    if (next) next();
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    if (!validate(f)) return;
    setBusy(f, true);
    try {
      await doLogin(f.email.value.trim(), f.password.value);
      f.reset();
      finishAuth('Signed in. Happy travels!');
    } catch (err) { showAuthError(f, err.message); } finally { setBusy(f, false); }
  });

  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    if (!validate(f)) return;
    setBusy(f, true);
    try {
      const email = f.email.value.trim();
      const password = f.password.value;
      await api('Register', { Username: f.username.value.trim(), Email: email, Password: password });
      await doLogin(email, password);
      f.reset();
      finishAuth('Account created. You are signed in.');
    } catch (err) { showAuthError(f, err.details?.length > 1 ? err.details.join(' ') : err.message); } finally { setBusy(f, false); }
  });

  $$('[data-auth-mode]').forEach((b) => b.addEventListener('click', () => setAuthMode(b.dataset.authMode)));
  $$('[data-close-auth]').forEach((b) => b.addEventListener('click', () => authDialog.close()));
  $$('[data-open-auth]').forEach((b) => b.addEventListener('click', () => openAuth()));
  authDialog.addEventListener('click', (e) => { if (e.target === authDialog) authDialog.close(); });

  /* ---------- tabs ---------- */
  const tabs = $$('.tab');
  function selectTab(tab, focus = false) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', (e) => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (k) { e.preventDefault(); selectTab(tabs[(i + k + tabs.length) % tabs.length], true); }
      if (e.key === 'Home') { e.preventDefault(); selectTab(tabs[0], true); }
      if (e.key === 'End') { e.preventDefault(); selectTab(tabs[tabs.length - 1], true); }
    });
  });

  /* ---------- parsers (plain text -> data) ---------- */
  const weatherIcon = (c = '') => {
    c = c.toLowerCase();
    if (c.includes('thunder')) return '⛈️';
    if (c.includes('snow') || c.includes('ice')) return '❄️';
    if (c.includes('rain') || c.includes('drizzle') || c.includes('shower')) return '🌧️';
    if (c.includes('fog') || c.includes('mist')) return '🌫️';
    if (c.includes('overcast')) return '☁️';
    if (c.includes('partially') || c.includes('partly')) return '⛅';
    if (c.includes('cloud')) return '☁️';
    if (c.includes('wind')) return '💨';
    if (c.includes('clear') || c.includes('sun')) return '☀️';
    return '🌤️';
  };

  function parseWeather(text) {
    const head = text.match(/^Weather in (.+)$/m);
    if (!head) return null;
    const days = text.split(/^Date:\s*/m).slice(1).map((block) => {
      const date = block.split('\n')[0].trim();
      const t = block.match(/Temperature:\s*(-?[\d.]+)\D+?(-?[\d.]+)/);
      return {
        date,
        max: t ? parseFloat(t[1]) : NaN,
        min: t ? parseFloat(t[2]) : NaN,
        humidity: parseFloat((block.match(/Humidity:\s*([\d.]+)/) || [])[1]),
        conditions: ((block.match(/Conditions:\s*(.+)/) || [])[1] || '').trim(),
        sunrise: ((block.match(/Sunrise:\s*(\S+)/) || [])[1] || '').slice(0, 5),
        sunset: ((block.match(/Sunset:\s*(\S+)/) || [])[1] || '').slice(0, 5),
      };
    }).filter((d) => d.date);
    return days.length ? { place: head[1].trim(), days } : null;
  }

  function parseCountry(text) {
    if (!text || /^not found/i.test(text)) return null;
    const first = text.split('\n')[0].trim();
    const nm = first.match(/^(.*?)\s*\((.*)\)\s*$/);
    const line = (k) => ((text.match(new RegExp(`^${k}:[ \\t]*(.+)$`, 'm')) || [])[1] || '').trim();
    const block = (k) => ((text.match(new RegExp(`^${k}:[ \\t]*\\r?\\n(.+)$`, 'm')) || [])[1] || '').trim();
    const num = (s) => parseFloat(s.replace(/[^\d.]/g, ''));
    const region = line('Region').split('/').map((s) => s.trim()).filter(Boolean);
    return {
      name: nm ? nm[1] : first,
      native: nm ? nm[2] : '',
      capital: line('Capital'),
      region: region.join(' · '),
      population: num(line('Population')),
      area: num(line('Area')),
      density: num(line('Population Density')),
      currency: block('Currency'),
      languages: block('Languages'),
      timezones: block('Timezones'),
      calling: line('Calling Code'),
      domain: line('Domain'),
      maps: safeUrl(line('Google Maps')),
      flag: safeUrl(line('Flag')),
      borders: line('Bordering Countries').split(',').map((s) => s.trim()).filter(Boolean),
      independent: /yes/i.test(line('Independent')),
    };
  }

  function parseDishes(text) {
    const out = [];
    const re = /^- (.+?)[ \t]*\r?\n[ \t]*(https?:\/\/\S+)/gm;
    let m;
    while ((m = re.exec(text))) out.push({ name: m[1].trim(), img: safeUrl(m[2]) });
    return out;
  }

  const firstUrl = (text) => safeUrl((text.match(/https?:\/\/\S+/) || [])[0]);

  /* ---------- renderers ---------- */
  function renderWeather(w) {
    const [today, ...rest] = w.days;
    const dow = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
    const md = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const deg = (n) => (Number.isFinite(n) ? `${Math.round(n)}°` : '-');
    return `
      <div class="block-card">
        <h3>🌤️ Weather forecast</h3>
        <div class="weather-head"><h2>${esc(w.place.replace(',', ', '))}</h2></div>
        <div class="today">
          <div class="big-icon" aria-hidden="true">${weatherIcon(today.conditions)}</div>
          <div>
            <div class="temp">${deg(today.max)}<small> / ${deg(today.min)}</small></div>
            <div class="cond">${esc(today.conditions)} · ${esc(md(today.date))}</div>
          </div>
          <div class="meta">
            <span>💧 Humidity ${Number.isFinite(today.humidity) ? Math.round(today.humidity) + '%' : '-'}</span>
            ${today.sunrise ? `<span>🌅 Sunrise ${esc(today.sunrise)}</span>` : ''}
            ${today.sunset ? `<span>🌇 Sunset ${esc(today.sunset)}</span>` : ''}
          </div>
        </div>
        ${rest.length ? `<div class="forecast" role="list">${rest.map((d) => `
          <div class="day" role="listitem" title="${esc(d.conditions)}">
            <div class="dow">${esc(dow(d.date))}</div><div class="date">${esc(md(d.date))}</div>
            <div class="ico" aria-hidden="true">${weatherIcon(d.conditions)}</div>
            <div><span class="hi">${deg(d.max)}</span><span class="lo">${deg(d.min)}</span></div>
            <div class="hum">💧 ${Number.isFinite(d.humidity) ? Math.round(d.humidity) + '%' : '-'}</div>
          </div>`).join('')}</div>` : ''}
      </div>`;
  }

  function renderCountry(c) {
    const fact = (label, value) => (value ? `<div class="fact"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>` : '');
    return `
      <div class="block-card">
        <h3>🌍 Country info</h3>
        <div class="country">
          ${c.flag ? `<img class="flag" src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}" loading="lazy">` : '<div></div>'}
          <div>
            <h2>${esc(c.name)}</h2>
            ${c.native && c.native !== c.name ? `<p class="native">${esc(c.native)}</p>` : '<p class="native"></p>'}
            <dl class="facts">
              ${fact('Capital', c.capital)}
              ${fact('Region', c.region)}
              ${fact('Population', Number.isFinite(c.population) ? fmtNum(c.population) : '')}
              ${fact('Area', Number.isFinite(c.area) ? `${fmtNum(c.area)} km²` : '')}
              ${fact('Density', Number.isFinite(c.density) ? `${c.density.toFixed(1)} / km²` : '')}
              ${fact('Currency', c.currency)}
              ${fact('Languages', c.languages)}
              ${fact('Calling code', c.calling)}
              ${fact('Internet domain', c.domain)}
            </dl>
            ${c.timezones ? `<div class="chips" aria-label="Timezones">${c.timezones.split(',').map((t) => `<span class="chip">🕒 ${esc(t.trim())}</span>`).join('')}</div>` : ''}
            ${c.borders.length && c.borders[0] !== '' ? `<div class="chips" aria-label="Bordering countries">${c.borders.map((b) => `<span class="chip">${esc(b)}</span>`).join('')}</div>` : ''}
            <div class="row-actions">
              ${c.maps ? `<a class="btn outline" href="${esc(c.maps)}" target="_blank" rel="noopener">📍 Open in Google Maps</a>` : ''}
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderDishes(list, cuisine) {
    return `
      <div class="block-card">
        <h3>🍽️ Popular ${esc(cuisine)} dishes</h3>
        <div class="dishes">${list.map((d) => `
          <div class="dish">
            ${d.img ? `<img src="${esc(d.img)}/preview" alt="${esc(d.name)}" loading="lazy" onerror="this.removeAttribute('onerror');this.src='${esc(d.img)}'">` : ''}
            <span>${esc(d.name)}</span>
          </div>`).join('')}</div>
      </div>`;
  }

  /* ---------- Explore ---------- */
  const exploreForm = $('#exploreForm');
  const exploreOut = $('#exploreResults');

  exploreForm.country.addEventListener('change', () => {
    const guess = COUNTRY_TO_CUISINE[exploreForm.country.value.trim().toLowerCase()];
    if (guess && !exploreForm.cuisine.dataset.touched) exploreForm.cuisine.value = guess;
  });
  exploreForm.cuisine.addEventListener('input', () => { exploreForm.cuisine.dataset.touched = '1'; });

  exploreForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(exploreForm)) return;
    const city = exploreForm.city.value.trim();
    const country = exploreForm.country.value.trim();
    let cuisine = exploreForm.cuisine.value.trim() || COUNTRY_TO_CUISINE[country.toLowerCase()] || '';

    setBusy(exploreForm, true);
    exploreOut.innerHTML = `<div id="xWeather">${skeleton()}</div><div id="xCountry">${skeleton()}</div><div id="xFood">${skeleton()}</div>`;
    const slot = (id, html) => { const el = $(id, exploreOut); if (el) el.innerHTML = html; };

    const weather = api('Weather', { 'Where would you like to travel (City)': city, Country: country })
      .then((t) => { const w = parseWeather(t); slot('#xWeather', w ? renderWeather(w) : errorCard(t && !/^weather/i.test(t) ? t : `No weather data found for ${city}.`)); })
      .catch((err) => slot('#xWeather', errorCard(err.message)));

    const info = api('Additional Information', { Country: country })
      .then((t) => { const c = parseCountry(t); slot('#xCountry', c ? renderCountry(c) : errorCard(`No country details found for "${country}".`)); })
      .catch((err) => slot('#xCountry', errorCard(err.message)));

    const food = cuisine
      ? api('Popular Food', { Country: cuisine })
        .then((t) => { const d = parseDishes(t); slot('#xFood', d.length ? renderDishes(d, cuisine) : emptyCard(`No dishes found for "${cuisine}". Try a nationality such as Italian, French or Thai.`)); })
        .catch((err) => slot('#xFood', errorCard(err.message)))
      : Promise.resolve(slot('#xFood', emptyCard('Add a cuisine (like Italian or Thai) to see popular local dishes.')));

    await Promise.allSettled([weather, info, food]);
    setBusy(exploreForm, false);
    exploreOut.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ---------- Currency ---------- */
  const currencyForm = $('#currencyForm');
  const currencyOut = $('#currencyResults');
  $$('input.upper').forEach((i) => i.addEventListener('input', () => { i.value = i.value.toUpperCase(); }));

  $('#swapBtn').addEventListener('click', () => {
    [currencyForm.from.value, currencyForm.to.value] = [currencyForm.to.value, currencyForm.from.value];
    if (currencyOut.innerHTML) currencyForm.requestSubmit();
  });

  currencyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(currencyForm)) return;
    const amount = parseFloat(currencyForm.amount.value);
    const from = currencyForm.from.value.trim().toUpperCase();
    const to = currencyForm.to.value.trim().toUpperCase();
    if (!(amount >= 0)) { currencyOut.innerHTML = errorCard('Enter a valid amount.'); return; }

    setBusy(currencyForm, true);
    currencyOut.innerHTML = skeleton();
    try {
      const text = await api('Exchange', { Amount: amount, 'Convert from': from, To: to });
      const m = text.match(/^(-?[\d.,]+(?:E[+-]?\d+)?)\s+([A-Za-z]{3})$/);
      if (!m) throw new ApiError(/incorrect/i.test(text) ? `We couldn't convert ${from} to ${to}. Check the currency codes.` : text);
      const value = parseFloat(m[1]);
      const pretty = Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : m[1];
      currencyOut.innerHTML = `
        <div class="block-card convert">
          <div class="from">${esc(amount.toLocaleString())} ${esc(from)} =</div>
          <div class="to">${esc(pretty)} ${esc(m[2].toUpperCase())}</div>
        </div>`;
    } catch (err) {
      currencyOut.innerHTML = errorCard(err.message, err.details);
    } finally { setBusy(currencyForm, false); }
  });

  /* ---------- Hotels & Flights (auth required) ---------- */
  const iso = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  const plusDays = (n, from = today) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };

  const hotelForm = $('#hotelForm');
  const flightForm = $('#flightForm');
  const hotelOut = $('#hotelResults');
  const flightOut = $('#flightResults');

  hotelForm.checkin.min = iso(today);
  hotelForm.checkout.min = iso(plusDays(1));
  hotelForm.checkin.value = iso(plusDays(14));
  hotelForm.checkout.value = iso(plusDays(17));
  hotelForm.checkin.addEventListener('change', () => {
    const ci = new Date(hotelForm.checkin.value);
    if (isNaN(ci)) return;
    hotelForm.checkout.min = iso(plusDays(1, ci));
    if (!hotelForm.checkout.value || new Date(hotelForm.checkout.value) <= ci) hotelForm.checkout.value = iso(plusDays(1, ci));
  });

  flightForm.departing.min = iso(today);
  flightForm.returning.min = iso(today);
  flightForm.departing.value = iso(plusDays(14));
  flightForm.returning.value = iso(plusDays(21));
  flightForm.departing.addEventListener('change', () => {
    flightForm.returning.min = flightForm.departing.value || iso(today);
    if (flightForm.returning.value && flightForm.returning.value < flightForm.departing.value) flightForm.returning.value = flightForm.departing.value;
  });
  flightForm.oneway.addEventListener('change', () => {
    flightForm.returning.disabled = flightForm.oneway.checked;
    if (flightForm.oneway.checked) flightForm.returning.value = '';
    else flightForm.returning.value = iso(plusDays(7, new Date(flightForm.departing.value || today)));
  });

  $$('[data-stepper]').forEach((s) => {
    const input = $('input', s);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]');
      if (!b) return;
      const min = +input.min || 0, max = +input.max || 99;
      input.value = Math.min(max, Math.max(min, (parseInt(input.value, 10) || 0) + +b.dataset.step));
    });
  });

  function linkCard(icon, title, subtitle, url, label) {
    return `
      <div class="block-card link-result">
        <div class="what"><span class="big" aria-hidden="true">${icon}</span><div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div></div>
        <a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>
      </div>`;
  }

  async function bookingSubmit(form, out, route, params, build) {
    if (!isSignedIn()) { openAuth(() => form.requestSubmit()); return; }
    setBusy(form, true);
    out.innerHTML = skeleton();
    try {
      const text = await api(route, params, { auth: true });
      const url = firstUrl(text);
      if (!url) throw new ApiError(/not found/i.test(text) ? 'No results found for these details.' : text || 'Could not create a booking link.');
      out.innerHTML = build(url);
    } catch (err) {
      if (err.status === 401) { session = null; store.set(null); renderAuth(); out.innerHTML = ''; openAuth(() => form.requestSubmit()); toast('Your session expired. Please sign in again.', 'error'); }
      else out.innerHTML = errorCard(err.message, err.details);
    } finally { setBusy(form, false); }
  }

  hotelForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate(hotelForm)) return;
    if (hotelForm.checkout.value <= hotelForm.checkin.value) { hotelOut.innerHTML = errorCard('Check-out must be after check-in.'); return; }
    const dest = hotelForm.destination.value.trim();
    bookingSubmit(hotelForm, hotelOut, 'Book Hotel', {
      'Country or city': dest,
      Checkin: hotelForm.checkin.value,
      Checkout: hotelForm.checkout.value,
      'Number of Adults': hotelForm.adults.value,
      'Number of children': hotelForm.children.value,
    }, (url) => linkCard('🏨', `Hotels in ${dest}`, `${hotelForm.checkin.value} → ${hotelForm.checkout.value} · ${hotelForm.adults.value} adult(s), ${hotelForm.children.value} child(ren)`, url, 'View on Booking.com'));
  });

  flightForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate(flightForm)) return;
    const from = flightForm.from.value.trim(), to = flightForm.to.value.trim();
    const oneWay = flightForm.oneway.checked || !flightForm.returning.value;
    bookingSubmit(flightForm, flightOut, 'Book Flight', {
      'Flying from': from,
      'Flying to': to,
      Departing: flightForm.departing.value,
      'Returning (Skip if you want one way)': oneWay ? '' : flightForm.returning.value,
    }, (url) => linkCard('✈️', `${from} → ${to}`, `${flightForm.departing.value}${oneWay ? ' · one way' : ' → ' + flightForm.returning.value}`, url, 'View on Google Flights'));
  });

  /* ---------- init ---------- */
  $('#countryList').innerHTML = COUNTRIES.map((c) => `<option value="${esc(c)}">`).join('');
  $('#cuisineList').innerHTML = CUISINES.map((c) => `<option value="${esc(c)}">`).join('');
  $('#currencyList').innerHTML = CURRENCIES.map((c) => `<option value="${c}">`).join('');
  renderAuth();
})();
