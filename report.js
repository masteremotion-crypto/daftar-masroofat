// report.js — تقرير الطالب لولي الأمر (واتساب)
(function () {
  const store = window.store;
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  let studentId = null;

  // الشهر المعروض في التطبيق (أو الشهر الحالي)
  function currentMonth() {
    const el = document.querySelector('.month-title');
    if (el) {
      const [name, year] = el.textContent.trim().split(' ');
      const m = MONTHS.indexOf(name) + 1;
      if (m && year) return `${year}-${String(m).padStart(2, '0')}`;
    }
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function buildReport(stu) {
    const month = currentMonth();
    const [y, m] = month.split('-').map(Number);

    const att = store.state.attendance.filter(
      (a) => a.student_id === stu.id && String(a.attendance_date).startsWith(month));
    const count = (s) => att.filter((a) => a.status === s).length;
    const absentDays = att.filter((a) => a.status === 'absent')
      .map((a) => Number(a.attendance_date.slice(8))).sort((a, b) => a - b);

    const pays = store.state.payments.filter(
      (p) => p.student_id === stu.id && p.period_month === month);
    const paid = pays.reduce((s, p) => s + Number(p.amount || 0), 0);

    const lines = [
      `📋 *تقرير الطالب/ة ${stu.name}*`,
      `🏫 ${store.centerName}`,
      `📆 شهر ${MONTHS[m - 1]} ${y}`,
      ``,
      `✅ حضور: ${count('present') + count('late')} (منهم تأخير: ${count('late')})`,
      `❌ غياب: ${count('absent')}`,
      absentDays.length ? `🗓️ أيام الغياب: ${absentDays.map((d) => `${d}/${m}`).join(' ، ')}` : '',
      ``,
      `💵 المدفوع: ${paid} ج.م`
    ];

    if (stu.billing_type !== 'session') {
      const discount = Math.max(Number(stu.discount || 0),
        pays.reduce((s, p) => s + Number(p.discount || 0), 0));
      const due = Math.max(0, Number(stu.monthly_fee || 0) - discount);
      lines.push(`📌 المتبقي: ${Math.max(0, due - paid)} ج.م`);
    }
    return lines.filter((l, i) => l !== '' || i === 3 || i === 7).join('\n');
  }

  function whatsappUrl(phone, text) {
    let n = String(phone || '').replace(/\D/g, '');
    if (n.startsWith('0020')) n = n.slice(2);
    else if (n.startsWith('0') && n.length === 11) n = '2' + n;
    else if (n.length === 10) n = '20' + n;
    return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  }

  // معرفة الطالب المفتوحة صفحته
  document.addEventListener('click', (e) => {
    const card = e.target.closest('[data-stu-detail]');
    if (card) studentId = card.dataset.stuDetail;
  }, true);

  // إضافة الزرار داخل صفحة الطالب
  new MutationObserver(() => {
    const payBtn = document.getElementById('detail-pay-btn');
    if (!payBtn || document.getElementById('parent-report-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'parent-report-btn';
    btn.className = 'btn btn-wa';
    btn.style.marginBottom = '10px';
    btn.textContent = '📋 تقرير لولي الأمر';
    btn.onclick = () => {
      const stu = store.state.students.find((s) => String(s.id) === String(studentId));
      if (stu) window.open(whatsappUrl(stu.parent_phone || stu.phone, buildReport(stu)), '_blank');
    };
    payBtn.parentElement.before(btn);
  }).observe(document.getElementById('modal-root'), { childList: true, subtree: true });
})();
