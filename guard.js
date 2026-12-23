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

    // رقم المدير مطلوب في كل تبديل
    if (pins.length) {
      const entered = window.prompt('أدخل الرقم السري للمدير:');
      if (entered === null) return;
      if (!pins.includes(entered.trim())) {
        window.alert('الرقم السري غير صحيح');
        return;
      }
    } else if (active && !isAdmin()) {
      window.alert('التبديل للمدير فقط. لم يتم تعيين رقم سري للمدير بعد.');
      return;
    }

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
})();
