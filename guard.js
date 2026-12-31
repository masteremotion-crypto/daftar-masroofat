// guard.js — صلاحيات المدير: المدير فقط يبدّل الحسابات ويعدّل ويحذف
(function () {
  const store = window.store;
  try { localStorage.removeItem('manager_device'); } catch (e) {} // إلغاء حفظ الجهاز

  // الأزرار الممنوعة على المشرف
  const ADMIN_ONLY = [
    '#add-staff-btn', '[data-edit-staff]', '[data-del-staff]',
    '[data-del-pay]', '#detail-del-btn',
    '#add-group-btn', '#empty-add-grp', '[data-edit-grp]', '[data-del-grp]',
    '#share-setup-btn', '#seed-cloud-btn', '#disconnect-sb-btn',
    '#export-json-btn', '#import-json-input',
    '#fab-btn[title="إضافة مجموعة جديدة"]'
  ].join(',');

  const ADMIN_FORMS = ['staff-form', 'group-form', 'supabase-form', 'center-name-form'];

  function isAdmin() {
    const active = store.getActiveStaff();
    return !!active && active.role === 'admin';
  }

  function stop(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  function switchTo(id) {
    const staff = store.state.staff_members;
    const target = staff.find((s) => String(s.id) === String(id));
    if (!target) return;
    const active = store.getActiveStaff();

    // نفس الحساب المفتوح: لا يوجد تبديل
    if (active && active.id === target.id) {
      document.getElementById('modal-root').innerHTML = '';
      return;
    }

    const pins = staff
      .filter((s) => s.role === 'admin' && s.pin)
      .map((s) => String(s.pin).trim());

    // رقم سري في كل تبديل: رقم المدير، أو رقم صاحب الحساب (للمساعد)
    const own = target.role !== 'admin' && target.pin ? String(target.pin).trim() : '';
    const allowed = own ? pins.concat(own) : pins;

    if (allowed.length) {
      const entered = window.prompt(`أدخل الرقم السري لحساب ${target.name}:`);
      if (entered === null) return;
      if (!allowed.includes(entered.trim())) {
        window.alert('الرقم السري غير صحيح');
        return;
      }
    } else if (active && !isAdmin()) {
      window.alert('لم يتم تعيين رقم سري لهذا الحساب.');
      return;
    }

    window.guardAdminOk = target.role === 'admin'; // تم التحقق من رقم المدير
    store.setActiveStaff(target.id);
    document.getElementById('modal-root').innerHTML = '';
    const tab = document.querySelector('.nav-item.active');
    if (tab) tab.click(); // إعادة رسم الصفحة
  }

  document.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-switch-to], [data-pick-staff]');
    if (pick) {
      stop(e);
      switchTo(pick.dataset.switchTo || pick.dataset.pickStaff);
      return;
    }
    if (!isAdmin() && e.target.closest(ADMIN_ONLY)) {
      stop(e);
      window.alert('هذه العملية للمدير فقط');
    }
  }, true);

  document.addEventListener('submit', (e) => {
    if (!isAdmin() && ADMIN_FORMS.includes(e.target.id)) {
      stop(e);
      window.alert('هذه العملية للمدير فقط');
    }
  }, true);

  // منع التسجيل إذا لم يكن التطبيق متصلاً بقاعدة البيانات
  function blockOffline(e) {
    if (store.mode === 'supabase') return;
    stop(e);
    window.alert('التطبيق غير متصل بقاعدة البيانات، ولن يتم التسجيل. تأكد من الإنترنت ثم أعد فتح التطبيق.');
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-att-set], #att-mark-all-btn')) blockOffline(e);
  }, true);
  document.addEventListener('submit', (e) => {
    if (['payment-form', 'student-form', 'group-form', 'staff-form'].includes(e.target.id)) blockOffline(e);
  }, true);
})();

// إخفاء الإجماليات عن المشرفين
(function () {
  const store = window.store;
  const style = document.createElement('style');
  style.textContent = `
    body.not-admin .hero-card,
    body.not-admin .kpi-grid,
    body.not-admin #qa-report,
    body.not-admin .section-head:has(#go-staff-btn),
    body.not-admin .section-head:has(#go-staff-btn) + .card,
    body.not-admin .card:has(#export-csv-btn) { display: none !important; }
  `;
  document.head.appendChild(style);

  function update() {
    const active = store.getActiveStaff();
    document.body.classList.toggle('not-admin', !active || active.role !== 'admin');
  }

  // يتحدث مع كل إعادة رسم للصفحة
  new MutationObserver(update).observe(document.getElementById('app-content'), { childList: true });
  store.onChange(update);
  update();
})();

// قفل عند فتح التطبيق على حساب المدير
(function () {
  const store = window.store;

  function check() {
    const active = store.getActiveStaff();
    if (!active || active.role !== 'admin' || window.guardAdminOk) return;
    if (document.getElementById('guard-lock')) return;
    const staff = store.state.staff_members;
    if (!staff.some((s) => s.role === 'admin' && s.pin)) return;

    const lock = document.createElement('div');
    lock.id = 'guard-lock';
    lock.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0F766E;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px';
    lock.innerHTML = `
      <form style="width:100%;max-width:300px">
        <h2>أدخل الرقم السري</h2>
        <input type="password" required style="width:100%;font-size:20px;padding:12px;margin:14px 0;border:0;border-radius:10px;text-align:center">
        <button type="submit" style="width:100%;font-size:18px;padding:12px;border:0;border-radius:10px">دخول</button>
        <p></p>
      </form>`;
    lock.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const pin = lock.querySelector('input').value.trim();
      const match = (s) => s.pin && String(s.pin).trim() === pin;
      const members = store.state.staff_members;
      const user = members.find((s) => s.role === 'admin' && match(s))
        || members.find((s) => s.role !== 'admin' && match(s));
      if (!user) {
        lock.querySelector('p').textContent = 'الرقم السري غير صحيح';
        return;
      }
      window.guardAdminOk = user.role === 'admin';
      lock.remove();
      store.setActiveStaff(user.id);
      const tab = document.querySelector('.nav-item.active');
      if (tab) tab.click();
    };
    document.body.appendChild(lock);
  }

  store.onChange(check);
  check();
})();
