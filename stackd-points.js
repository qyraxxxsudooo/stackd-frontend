/* Shared points pool: header counter with realtime updates, per-person daily usage, admin control. */
(function stackdPoints() {
  'use strict';

  const TABLE = 'stackd_points_pool';
  const host = document.querySelector('header.nav');
  if (!host || typeof _supabase === 'undefined') return;

  const state = { balance: 0, limit: null, used: null, loaded: false };
  const tl = (ru, en, az) => (S.lang === 'en' ? en : S.lang === 'az' ? az : ru);
  const fmtN = n => Number(n || 0).toLocaleString(S.lang === 'en' ? 'en-US' : S.lang === 'az' ? 'az-AZ' : 'ru-RU');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const pill = document.createElement('div');
  pill.id = 'stackdPoints';
  pill.className = 'stackd-points';
  pill.hidden = true;
  pill.innerHTML = `<button type="button" class="stackd-points-btn" aria-haspopup="dialog" aria-expanded="false">
      <span class="stackd-points-label"></span>
      <strong id="stackdPointsValue">0</strong>
      <small id="stackdPointsMe" hidden></small>
    </button>
    <div class="stackd-points-panel glass" role="dialog" hidden></div>`;
  host.insertBefore(pill, document.getElementById('userProfile') || null);

  const toggleBtn = pill.querySelector('.stackd-points-btn');
  const panel = pill.querySelector('.stackd-points-panel');

  function paint() {
    const admin = typeof isAdmin === 'function' && isAdmin();
    pill.hidden = !state.loaded || (state.balance <= 0 && !admin);
    pill.querySelector('.stackd-points-label').textContent = tl('Общий балл', 'Shared points', 'Ümumi bal');
    pill.querySelector('#stackdPointsValue').textContent = fmtN(state.balance);
    pill.classList.toggle('is-empty', state.balance <= 0);
    const me = pill.querySelector('#stackdPointsMe');
    const showMe = state.limit !== null && state.used !== null;
    me.hidden = !showMe;
    me.textContent = showMe ? tl(`сегодня ${fmtN(state.used)} из ${fmtN(state.limit)}`, `today ${fmtN(state.used)} of ${fmtN(state.limit)}`, `bu gün ${fmtN(state.used)} / ${fmtN(state.limit)}`) : '';
    toggleBtn.disabled = !admin;
    toggleBtn.title = admin ? tl('Настроить общий балл', 'Configure shared points', 'Ümumi balı tənzimləyin') : '';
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

  function closePanel() {
    panel.hidden = true;
    toggleBtn.setAttribute('aria-expanded', 'false');
  }

  function openPanel() {
    panel.innerHTML = `
      <h4>${tl('Общий балл', 'Shared points', 'Ümumi bal')}</h4>
      <label>${tl('Сейчас в запасе', 'In the pool now', 'Havuzda indi')}
        <input id="stackdPoolBalance" type="number" min="0" step="1" inputmode="numeric" value="${esc(state.balance)}"></label>
      <label>${tl('Лимит на человека в день', 'Daily limit per person', 'Hər adam üçün gündəlik limit')}
        <input id="stackdPoolLimit" type="number" min="1" step="1" inputmode="numeric" value="${esc(state.limit ?? '')}" placeholder="${tl('без лимита', 'no limit', 'limit yoxdur')}"></label>
      <p class="stackd-points-hint">${tl('Пустой лимит значит без ограничения. Изменения видны всем сразу.', 'An empty limit means no cap. Changes show for everyone at once.', 'Limit boş olsa məhdudiyyət yoxdur. Dəyişikliklər hamıya dərhal görünür.')}</p>
      <div class="stackd-points-actions">
        <button type="button" class="btn btn-ghost sm" data-pp="close">${tl('Закрыть', 'Close', 'Bağla')}</button>
        <button type="button" class="btn btn-primary sm" data-pp="save">${tl('Сохранить', 'Save', 'Saxla')}</button>
      </div>
      <small class="stackd-points-msg" aria-live="polite"></small>`;
    panel.hidden = false;
    toggleBtn.setAttribute('aria-expanded', 'true');
    panel.querySelector('#stackdPoolBalance')?.focus();
  }

  async function savePanel() {
    const msg = panel.querySelector('.stackd-points-msg');
    const balRaw = panel.querySelector('#stackdPoolBalance').value.trim();
    const limRaw = panel.querySelector('#stackdPoolLimit').value.trim();
    if (!/^\d+$/.test(balRaw) || Number(balRaw) > 2000000000) { msg.textContent = tl('Введите целое число, 0 или больше.', 'Enter a whole number, 0 or more.', '0 və ya böyük tam ədəd yazın.'); return; }
    if (limRaw !== '' && (!/^\d+$/.test(limRaw) || Number(limRaw) < 1 || Number(limRaw) > 2000000000)) { msg.textContent = tl('Лимит — целое число от 1, или оставьте пустым.', 'The limit is a whole number from 1, or leave it empty.', 'Limit 1-dən başlayan tam ədəd olmalıdır, ya boş qoyun.'); return; }
    const payload = { p_balance: Number(balRaw), p_daily_limit: limRaw === '' ? null : Number(limRaw) };
    const { error } = await _supabase.rpc('stackd_admin_set_points', payload);
    if (error) { msg.textContent = error.message || tl('Не удалось сохранить.', 'Could not save.', 'Saxlamaq olmadı.'); return; }
    applyPool({ balance: payload.p_balance, daily_limit_per_user: payload.p_daily_limit });
    msg.textContent = tl('Сохранено.', 'Saved.', 'Saxlanıldı.');
  }

  toggleBtn.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
  panel.addEventListener('click', event => {
    const act = event.target.closest('[data-pp]')?.dataset.pp;
    if (act === 'close') closePanel();
    if (act === 'save') savePanel();
  });
  document.addEventListener('click', event => { if (!pill.contains(event.target)) closePanel(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closePanel(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadPool(); } });
  _supabase.auth.onAuthStateChange(() => { loadMe(); });
  document.addEventListener('staked:lang', paint);

  loadPool();
  subscribe();
})();
