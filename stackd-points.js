/* Shared points pool: a centred hero block with a live count-up, an explanation and an admin panel.
   Replaces the showcase slider on the home page and the small header counter. */
(function stackdPoints() {
  'use strict';

  const TABLE = 'stackd_points_pool';
  const main = document.getElementById('top');
  if (!main || typeof _supabase === 'undefined') return;

  const showcase = main.querySelector('.showcase');
  if (showcase) showcase.style.display = 'none';

  const state = { balance: 0, limit: null, used: null, loaded: false, shown: 0, raf: 0 };
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tl = (ru, en, az) => (S.lang === 'en' ? en : S.lang === 'az' ? az : ru);
  const fmtN = n => Math.round(Number(n) || 0).toLocaleString(S.lang === 'en' ? 'en-US' : S.lang === 'az' ? 'az-AZ' : 'ru-RU');
  const isAdminUser = () => typeof isAdmin === 'function' && isAdmin();

  const section = document.createElement('section');
  section.id = 'stackdPointsHero';
  section.className = 'stp-hero';
  section.setAttribute('aria-labelledby', 'stpEyebrow');
  section.hidden = true;
  section.innerHTML = `
    <div class="stp-glow" aria-hidden="true"></div>
    <p class="stp-eyebrow" id="stpEyebrow"></p>
    <div class="stp-figure">
      <strong class="stp-value" id="stpValue" aria-live="polite">0</strong>
      <span class="stp-unit" id="stpUnit"></span>
    </div>
    <p class="stp-lead" id="stpLead"></p>
    <ol class="stp-steps" id="stpSteps"></ol>
    <p class="stp-limit" id="stpLimit" hidden></p>
    <p class="stp-empty" id="stpEmpty" hidden></p>
    <div class="stp-admin" id="stpAdmin" hidden>
      <button type="button" class="btn btn-ghost sm" data-stp="open" aria-expanded="false"></button>
      <div class="stp-panel" id="stpPanel" hidden></div>
    </div>`;
  main.insertBefore(section, showcase || main.firstChild);

  const $$ = sel => section.querySelector(sel);

  function renderStatic() {
    $$('#stpEyebrow').textContent = tl('Общий балл STAKED', 'STAKED shared points', 'STAKED ümumi balı');
    $$('#stpUnit').textContent = tl('баллов', 'points', 'bal');
    $$('#stpLead').textContent = tl(
      'Баллы общие для всех гостей. Товар с отметкой в баллах вы оплачиваете деньгами как обычно, а баллы списываются из общего запаса.',
      'Points are shared by all guests. You still pay for a points item in money as usual, and the points come out of the shared pool.',
      'Ballar bütün qonaqlar üçün ümumidir. Ballı məhsulu adi kimi pulla ödəyirsiniz, ballar isə ümumi havuzdan çıxılır.'
    );
    $$('#stpSteps').innerHTML = [
      tl('Выберите товар с отметкой в баллах', 'Pick an item marked with points', 'Ballı işarəsi olan məhsulu seçin'),
      tl('Оплатите заказ балансом в AZN', 'Pay for the order from your AZN balance', 'Sifarişi AZN balansınızla ödəyin'),
      tl('Баллы спишутся из общего запаса', 'The points are taken from the shared pool', 'Ballar ümumi havuzdan çıxılacaq'),
    ].map((text, i) => `<li><span class="stp-num">${i + 1}</span><span>${text}</span></li>`).join('');
    $$('#stpAdmin [data-stp="open"]').textContent = tl('Настроить запас и лимит', 'Set the pool and the limit', 'Havuzu və limiti tənzimləyin');
    $$('#stpEmpty').textContent = tl('Запас пока пуст. Баллы появятся скоро.', 'The pool is empty for now. Points will show up soon.', 'Hazırda havuz boşdur. Ballar tezliklə görünəcək.');
  }

  function renderLimit() {
    const el = $$('#stpLimit');
    if (state.limit === null) {
      el.textContent = tl('Лимита нет: баллы доступны без ограничения на человека.', 'No limit: points are not capped per person.', 'Limit yoxdur: ballar adama görə məhdudlaşdırılmır.');
    } else {
      const base = tl(
        `Лимит: до ${fmtN(state.limit)} баллов в день на человека (день по времени Баку).`,
        `Limit: up to ${fmtN(state.limit)} points per person per day (Baku time).`,
        `Limit: adam üçün gündə ${fmtN(state.limit)} ballacan (Bakı vaxtı ilə).`
      );
      const mine = state.used !== null
        ? ' ' + tl(`Сегодня вы использовали ${fmtN(state.used)}.`, `You used ${fmtN(state.used)} today.`, `Bu gün istifadə etdiniz: ${fmtN(state.used)}.`)
        : '';
      el.textContent = base + mine;
    }
    el.hidden = false;
  }

  function animateTo(target) {
    cancelAnimationFrame(state.raf);
    const from = state.shown;
    const value = Math.max(0, Math.round(Number(target) || 0));
    const valueEl = $$('#stpValue');
    if (reduceMotion || from === value) {
      state.shown = value;
      valueEl.textContent = fmtN(value);
      return;
    }
    const start = performance.now(), dur = 900;
    valueEl.classList.add('is-counting');
    const step = now => {
      const k = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      state.shown = Math.round(from + (value - from) * eased);
      valueEl.textContent = fmtN(state.shown);
      if (k < 1) state.raf = requestAnimationFrame(step);
      else {
        state.shown = value;
        valueEl.classList.remove('is-counting');
        valueEl.classList.remove('is-bump');
        void valueEl.offsetWidth;
        valueEl.classList.add('is-bump');
      }
    };
    state.raf = requestAnimationFrame(step);
  }

  function paint() {
    document.dispatchEvent(new CustomEvent('stackd:points', { detail: { balance: state.balance, limit: state.limit, used: state.used, loaded: state.loaded } }));
    section.hidden = !state.loaded;
    renderStatic();
    animateTo(state.balance);
    $$('#stpEmpty').hidden = !(state.loaded && state.balance <= 0);
    renderLimit();
    const admin = isAdminUser();
    $$('#stpAdmin').hidden = !admin;
  }

  // Re-render the hero when the language changes, so its text follows the switcher.
  if (typeof applyLanguage === 'function') {
    const previousApplyLanguage = applyLanguage;
    applyLanguage = function stackdPointsApplyLanguage() {
      const result = previousApplyLanguage.apply(this, arguments);
      if (state.loaded) paint();
      return result;
    };
  }

  function applyPool(row) {
    state.balance = Math.max(0, Number(row.balance) || 0);
    state.limit = row.daily_limit_per_user == null ? null : Number(row.daily_limit_per_user);
    state.loaded = true;
    paint();
    loadMe();
  }

  async function loadPool() {
    const { data, error } = await _supabase.from(TABLE).select('balance,daily_limit_per_user').eq('singleton', true).maybeSingle();
    if (error) { console.error('Points pool load failed:', error); return; }
    if (data) applyPool(data);
  }

  async function loadMe() {
    const { data: sessionData } = await _supabase.auth.getSession();
    if (!sessionData?.session) { state.used = null; paint(); return; }
    const { data, error } = await _supabase.rpc('stackd_points_me');
    state.used = error ? null : Number(data?.used_today) || 0;
    paint();
  }

  function subscribe() {
    try {
      _supabase.channel('stackd-points-pool')
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, payload => {
          if (payload?.new) applyPool(payload.new);
        })
        .subscribe();
    } catch (error) { console.error('Points realtime failed:', error); }
  }

  const panel = $$('#stpPanel');
  const openBtn = $$('#stpAdmin [data-stp="open"]');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function closePanel() {
    panel.hidden = true;
    openBtn.setAttribute('aria-expanded', 'false');
  }

  function openPanel() {
    panel.innerHTML = `
      <label>${tl('Сейчас в запасе', 'In the pool now', 'Havuzda indi')}
        <input id="stpBalance" type="number" min="0" step="1" inputmode="numeric" value="${esc(state.balance)}"></label>
      <label>${tl('Лимит на человека в день', 'Daily limit per person', 'Hər adam üçün gündəlik limit')}
        <input id="stpLimitInput" type="number" min="1" step="1" inputmode="numeric" value="${esc(state.limit ?? '')}" placeholder="${tl('без лимита', 'no limit', 'limit yoxdur')}"></label>
      <p class="stp-note">${tl('Пустой лимит значит без ограничения. Изменения видны всем сразу.', 'An empty limit means no cap. Changes show for everyone at once.', 'Limit boş olsa məhdudiyyət yoxdur. Dəyişikliklər hamıya dərhal görünür.')}</p>
      <div class="stp-actions">
        <button type="button" class="btn btn-ghost sm" data-stp="close">${tl('Закрыть', 'Close', 'Bağla')}</button>
        <button type="button" class="btn btn-primary sm" data-stp="save">${tl('Сохранить', 'Save', 'Saxla')}</button>
      </div>
      <small class="stp-msg" aria-live="polite"></small>`;
    panel.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    panel.querySelector('#stpBalance')?.focus();
  }

  async function savePanel() {
    const msg = panel.querySelector('.stp-msg');
    const balRaw = panel.querySelector('#stpBalance').value.trim();
    const limRaw = panel.querySelector('#stpLimitInput').value.trim();
    if (!/^\d+$/.test(balRaw) || Number(balRaw) > 2000000000) { msg.textContent = tl('Введите целое число, 0 или больше.', 'Enter a whole number, 0 or more.', '0 və ya böyük tam ədəd yazın.'); return; }
    if (limRaw !== '' && (!/^\d+$/.test(limRaw) || Number(limRaw) < 1 || Number(limRaw) > 2000000000)) { msg.textContent = tl('Лимит: целое число от 1, или оставьте пустым.', 'The limit is a whole number from 1, or leave it empty.', 'Limit 1-dən başlayan tam ədəd olmalıdır, ya boş qoyun.'); return; }
    const payload = { p_balance: Number(balRaw), p_daily_limit: limRaw === '' ? null : Number(limRaw) };
    const { error } = await _supabase.rpc('stackd_admin_set_points', payload);
    if (error) { msg.textContent = error.message || tl('Не удалось сохранить.', 'Could not save.', 'Saxlamaq olmadı.'); return; }
    applyPool({ balance: payload.p_balance, daily_limit_per_user: payload.p_daily_limit });
    msg.textContent = tl('Сохранено.', 'Saved.', 'Saxlanıldı.');
  }

  openBtn.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
  panel.addEventListener('click', event => {
    const act = event.target.closest('[data-stp]')?.dataset.stp;
    if (act === 'close') closePanel();
    if (act === 'save') savePanel();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closePanel(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadPool(); });
  _supabase.auth.onAuthStateChange(() => { loadMe(); });
  document.addEventListener('staked:lang', paint);

  loadPool();
  subscribe();
})();
