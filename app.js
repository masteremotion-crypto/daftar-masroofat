// =========================================================================
// app.js — واجهة وتفاعلات تطبيق "دفتر المصروفات" (RTL Mobile-First PWA)
// =========================================================================

(function () {
  const store = window.store;

  const MONTHS_AR = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];

  const METHOD_LABELS = {
    cash: 'كاش',
    vodafone_cash: 'فودافون كاش',
    instapay: 'إنستاباي',
    bank: 'تحويل بنكي'
  };

  const GROUP_COLORS = ['#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#D97706', '#059669'];

  // Embed SQL schema snippet directly so non-technical users can copy it with 1 tap from inside the app
  const SQL_SCHEMA_COPY = `-- دفتر المصروفات — قاعدة بيانات Supabase (مزامنة لحظية بين الهواتف)
create extension if not exists "pgcrypto";

create table if not exists public.groups (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  name text not null,
  stage text default '',
  billing_type text not null default 'monthly' check (billing_type in ('monthly', 'session')),
  default_fee numeric(10, 2) not null default 0 check (default_fee >= 0),
  schedule text default '',
  color text not null default '#0F766E',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_members (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  name text not null,
  role text not null default 'assistant' check (role in ('admin', 'assistant')),
  pin text default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.students (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  name text not null,
  phone text default '',
  parent_phone text default '',
  group_id text references public.groups(id) on delete set null,
  billing_type text not null default 'monthly' check (billing_type in ('monthly', 'session')),
  monthly_fee numeric(10, 2) not null default 0 check (monthly_fee >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  notes text default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  student_id text not null references public.students(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  billing_type text not null default 'monthly' check (billing_type in ('monthly', 'session')),
  period_month text not null,
  session_label text default '',
  method text not null default 'cash' check (method in ('cash', 'vodafone_cash', 'instapay', 'bank')),
  recorded_by_id text references public.staff_members(id) on delete set null,
  recorded_by_name text not null default 'غير محدد',
  notes text default '',
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  student_id text not null references public.students(id) on delete cascade,
  group_id text references public.groups(id) on delete set null,
  attendance_date text not null,
  status text not null check (status in ('present', 'absent', 'late')),
  notes text default '',
  recorded_by_id text references public.staff_members(id) on delete set null,
  recorded_by_name text not null default 'غير محدد',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, student_id, attendance_date)
);

alter table public.groups replica identity full;
alter table public.staff_members replica identity full;
alter table public.students replica identity full;
alter table public.payments replica identity full;
alter table public.attendance replica identity full;

do $$ begin alter publication supabase_realtime add table public.groups; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.staff_members; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.students; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.payments; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.attendance; exception when duplicate_object then null; end $$;

alter table public.groups enable row level security;
alter table public.staff_members enable row level security;
alter table public.students enable row level security;
alter table public.payments enable row level security;
alter table public.attendance enable row level security;

drop policy if exists "groups_open_rw" on public.groups;
create policy "groups_open_rw" on public.groups for all using (true) with check (true);
drop policy if exists "staff_open_rw" on public.staff_members;
create policy "staff_open_rw" on public.staff_members for all using (true) with check (true);
drop policy if exists "students_open_rw" on public.students;
create policy "students_open_rw" on public.students for all using (true) with check (true);
drop policy if exists "payments_open_rw" on public.payments;
create policy "payments_open_rw" on public.payments for all using (true) with check (true);
drop policy if exists "attendance_open_rw" on public.attendance;
create policy "attendance_open_rw" on public.attendance for all using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.groups to anon, authenticated;
grant select, insert, update, delete on table public.staff_members to anon, authenticated;
grant select, insert, update, delete on table public.students to anon, authenticated;
grant select, insert, update, delete on table public.payments to anon, authenticated;
grant select, insert, update, delete on table public.attendance to anon, authenticated;`;

  // UI State
  const ui = {
    tab: 'dashboard', // 'dashboard' | 'students' | 'attendance' | 'payments' | 'more'
    moreSubTab: 'sync', // 'groups' | 'sync'
    month: window.getCurrentMonthKey(),
    attDate: window.getTodayDateKey(),
    attGroupFilter: 'all',
    attSearch: '',
    studentSearch: '',
    studentFilter: 'all', // 'all' | 'paid' | 'partial' | 'unpaid' | 'session'
    studentGroupFilter: 'all',
    paymentSearch: '',
    paymentStaffFilter: 'all'
  };

  // Helpers
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(n) {
    const val = Number(n || 0);
    return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function formatMonthLabel(key) {
    const [y, m] = String(key).split('-').map(Number);
    if (!y || !m) return key;
    return `${MONTHS_AR[m - 1] || m} ${y}`;
  }

  function shiftMonth(key, delta) {
    const [y, m] = String(key).split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function shiftDate(dateKey, deltaDays) {
    const [y, m, d] = String(dateKey).split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function formatDateArabic(dateKey) {
    const [y, m, d] = String(dateKey).split('-').map(Number);
    if (!y || !m || !d) return dateKey;
    const isTodayKey = dateKey === window.getTodayDateKey();
    return `${isTodayKey ? 'اليوم • ' : ''}${d} ${MONTHS_AR[m - 1] || m} ${y}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const datePart = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    let h = d.getHours();
    const min = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12 || 12;
    return `${datePart} • ${h}:${min} ${ampm}`;
  }

  function isToday(iso) {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
  }

  function normalizeEgyptPhone(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0020')) digits = digits.slice(2);
    else if (digits.startsWith('0') && digits.length === 11) digits = '20' + digits.slice(1);
    else if (!digits.startsWith('20') && digits.length === 10) digits = '20' + digits;
    return digits;
  }

  function buildWhatsAppUrl(phone, text) {
    const normalized = normalizeEgyptPhone(phone);
    const encoded = encodeURIComponent(text);
    return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  }

  function toast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-10px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  async function copyText(text, successMsg = 'تم النسخ بنجاح') {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg, 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        toast(successMsg, 'success');
      } catch {
        toast('لم نتمكن من النسخ، انسخ يدوياً.', 'error');
      }
      ta.remove();
    }
  }

  function getGroupById(id) {
    return store.state.groups.find((g) => g.id === id) || null;
  }

  function getStudentById(id) {
    return store.state.students.find((s) => s.id === id) || null;
  }

  function getStudentMonthStatus(student, monthKey) {
    const payments = store.state.payments.filter(
      (p) => p.student_id === student.id && p.period_month === monthKey
    );
    const paid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const extraDiscount = payments.reduce((sum, p) => sum + Number(p.discount || 0), 0);

    if (student.billing_type === 'session') {
      return {
        isSession: true,
        expected: 0,
        paid,
        remaining: 0,
        sessionsCount: payments.length,
        status: payments.length > 0 ? 'session' : 'unpaid',
        label: payments.length > 0 ? `${payments.length} حصة مدفوعة` : 'لم يدفع بعد',
        payments
      };
    }

    const baseFee = Number(student.monthly_fee || 0);
    const totalDiscount = Math.max(Number(student.discount || 0), extraDiscount);
    const netDue = Math.max(0, baseFee - totalDiscount);
    const remaining = Math.max(0, netDue - paid);

    let status = 'unpaid';
    let label = 'متأخر';
    if (netDue === 0 || paid >= netDue) {
      status = 'paid';
      label = 'مدفوع';
    } else if (paid > 0) {
      status = 'partial';
      label = 'دفع جزئي';
    }

    return { isSession: false, expected: netDue, paid, remaining, sessionsCount: payments.length, status, label, payments };
  }

  function computeMonthSummary(monthKey) {
    const activeStudents = store.state.students.filter((s) => s.active !== false);
    const monthPayments = store.state.payments.filter((p) => p.period_month === monthKey);
    const totalCollected = monthPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const todayCollected = store.state.payments
      .filter((p) => isToday(p.paid_at))
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    let totalExpected = 0;
    let totalRemaining = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    let sessionCount = 0;

    for (const stu of activeStudents) {
      const st = getStudentMonthStatus(stu, monthKey);
      if (st.isSession) {
        sessionCount++;
      } else {
        totalExpected += st.expected;
        totalRemaining += st.remaining;
        if (st.status === 'paid') paidCount++;
        else if (st.status === 'partial') partialCount++;
        else unpaidCount++;
      }
    }

    // Breakdown by staff member
    const staffMap = new Map();
    for (const stf of store.state.staff_members) {
      staffMap.set(stf.id, { id: stf.id, name: stf.name, role: stf.role, monthTotal: 0, todayTotal: 0, count: 0 });
    }
    for (const p of monthPayments) {
      const key = p.recorded_by_id || p.recorded_by_name || 'unknown';
      if (!staffMap.has(key)) {
        staffMap.set(key, { id: key, name: p.recorded_by_name || 'غير محدد', role: 'assistant', monthTotal: 0, todayTotal: 0, count: 0 });
      }
      const entry = staffMap.get(key);
      entry.monthTotal += Number(p.amount || 0);
      entry.count += 1;
      if (isToday(p.paid_at)) entry.todayTotal += Number(p.amount || 0);
    }

    const monthlyCollected = monthPayments
      .filter((p) => p.billing_type !== 'session')
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const progressPct = totalExpected > 0 ? Math.min(100, Math.round((monthlyCollected / totalExpected) * 100)) : 0;

    return {
      totalStudents: activeStudents.length,
      totalCollected,
      todayCollected,
      totalExpected,
      totalRemaining,
      paidCount,
      partialCount,
      unpaidCount,
      sessionCount,
      progressPct,
      staffBreakdown: Array.from(staffMap.values()).sort((a, b) => b.monthTotal - a.monthTotal),
      monthPayments
    };
  }

  function requirePinIfProtected(actionLabel, callback) {
    const active = store.getActiveStaff();
    // If active staff is admin without pin, allow immediately.
    // If an admin account has a PIN and the current user is an assistant, ask for Admin PIN.
    const adminWithPin = store.state.staff_members.find((s) => s.role === 'admin' && s.pin);
    if (!adminWithPin || (active && active.role === 'admin' && !active.pin)) {
      callback();
      return;
    }
    if (active && active.role === 'admin' && active.pin) {
      callback();
      return;
    }
function verifyStaffSwitch(targetStaff, callback) {
  if (!targetStaff) return;
  // المدير بدون PIN يدخل مباشرة كما في منطقك الحالي
  if (targetStaff.role === 'admin' && !targetStaff.pin) {
    return callback();
  }
  // أي حساب له PIN (مشرف أو مدير) يُطلب منه إدخال رقمه السري
  if (targetStaff.pin) {
    const entered = window.prompt(`أدخل الرقم السري لحساب ${targetStaff.name}:`);
    if (entered === null) return;
    if (String(entered).trim() !== String(targetStaff.pin).trim()) {
      window.alert('الرقم السري غير صحيح');
      return;
    }
  } else if (targetStaff.role !== 'admin') {
    // لو المشرف ليس له PIN في الجدول، امنع الدخول حتى يُعيّن له رقم
    window.alert('هذا المشرف ليس له رقم سري؛ عيّنه أولاً من الإدارة.');
    return;
  }
  callback();
}
    

    openModal(`
      <div class="sheet-header">
        <h3>تأكيد صلاحية المدير</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <p class="help-text" style="margin-bottom:12px;">لتنفيذ "${esc(actionLabel)}" يرجى إدخال الرقم السري للمدير.</p>
      <form id="pin-form">
        <div class="form-group">
          <label>الرقم السري (PIN)</label>
          <input type="password" inputmode="numeric" name="pin" required autofocus placeholder="••••" />
        </div>
        <button class="btn btn-primary" type="submit">تأكيد</button>
      </form>
    `);

    document.getElementById('pin-form').onsubmit = (e) => {
      e.preventDefault();
      const pin = new FormData(e.target).get('pin').trim();
     const matched = store.state.staffMembers.some((s) => s.role === 'admin' && String(s.pin || '').trim() === pin);
      if (matched) {
        closeModal();
        callback();
      } else {
        toast('الرقم السري غير صحيح', 'error');
      }
    };
  }

  // ------------------ HEADER & NAVIGATION ------------------
  function renderHeader() {
    document.getElementById('header-center-name').textContent = store.centerName || 'دفتر المصروفات';
    const syncBtn = document.getElementById('sync-status-btn');
    const syncLabel = document.getElementById('sync-status-label');
    syncBtn.className = 'sync-pill';

    if (store.syncStatus === 'live') {
      syncBtn.classList.add('live');
      syncLabel.textContent = 'متصل لحظياً بين الهواتف';
    } else if (store.syncStatus === 'connecting') {
      syncLabel.textContent = 'جاري الاتصال بالسحابة...';
    } else if (store.syncStatus === 'offline') {
      syncBtn.classList.add('offline');
      syncLabel.textContent = 'لا يوجد إنترنت';
    } else if (store.syncStatus === 'error') {
      syncBtn.classList.add('error');
      syncLabel.textContent = 'خطأ في الربط — اضغط للإعداد';
    } else {
      syncLabel.textContent = 'وضع تجريبي (اربط الهواتف من الإعدادات)';
    }

    const active = store.getActiveStaff();
    document.getElementById('active-staff-btn').textContent = active ? `👤 ${active.name.split(' ')[0]}${active.name.includes(' ') ? ' ' + active.name.split(' ')[1] : ''}` : 'اختر المستخدم';

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === ui.tab);
    });

    const fab = document.getElementById('fab-btn');
    if (ui.tab === 'students') {
      fab.title = 'إضافة طالب جديد';
      fab.onclick = () => openStudentModal();
    } else if (ui.tab === 'more' && ui.moreSubTab === 'groups') {
      fab.title = 'إضافة مجموعة جديدة';
      fab.onclick = () => openGroupModal();
    } else {
      fab.title = 'تسجيل دفعة جديدة';
      fab.onclick = () => openPaymentModal();
    }
  }

  function renderMonthBar() {
    return `
      <div class="month-bar">
        <button type="button" id="month-prev" aria-label="الشهر السابق">‹</button>
        <div class="month-title">${esc(formatMonthLabel(ui.month))}</div>
        <button type="button" id="month-next" aria-label="الشهر التالي">›</button>
      </div>
    `;
  }

  function bindMonthBar() {
    const prev = document.getElementById('month-prev');
    const next = document.getElementById('month-next');
    if (prev) prev.onclick = () => { ui.month = shiftMonth(ui.month, -1); render(); };
    if (next) next.onclick = () => { ui.month = shiftMonth(ui.month, 1); render(); };
  }

  // ------------------ TAB 1: DASHBOARD ------------------
  function renderDashboard() {
    const sum = computeMonthSummary(ui.month);
    const recent = store.state.payments.slice(0, 6);

    const demoBanner = store.mode === 'demo' ? `
      <div class="demo-banner">
        <div>
          <strong>وضع تجريبي على جهازك.</strong>
          عشان التعديل يظهر تلقائياً على باقي الهواتف اربطه بـ Supabase المجاني.
        </div>
        <button type="button" id="banner-setup-btn">اربط الآن</button>
      </div>
    ` : '';

    return `
      ${demoBanner}
      ${renderMonthBar()}

      <div class="hero-card">
        <div class="hero-label">إجمالي المحصّل في ${esc(formatMonthLabel(ui.month))}</div>
        <div class="hero-amount">${formatMoney(sum.totalCollected)}<small>ج.م</small></div>
        <div class="progress-wrap">
          <div class="progress-track">
            <div class="progress-fill" style="width:${sum.progressPct}%"></div>
          </div>
          <div class="progress-meta">
            <span>تحصيل الشهري: ${sum.progressPct}%</span>
            <span>المتبقي: ${formatMoney(sum.totalRemaining)} ج.م</span>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">تحصيل اليوم</div>
          <div class="kpi-val primary">${formatMoney(sum.todayCollected)} ج</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">إجمالي الطلبة</div>
          <div class="kpi-val">${sum.totalStudents}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">طلبة دفعوا بالكامل</div>
          <div class="kpi-val paid">${sum.paidCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">متأخرين / دفع جزئي</div>
          <div class="kpi-val unpaid">${sum.unpaidCount + sum.partialCount}</div>
        </div>
      </div>

      <div class="quick-actions">
        <button class="qa-btn primary" type="button" id="qa-pay">
          <span class="qa-icon">💵</span>
          <span>تسجيل دفعة</span>
        </button>
        <button class="qa-btn blue" type="button" id="qa-attendance">
          <span class="qa-icon">✅</span>
          <span>تسجيل حضور</span>
        </button>
        <button class="qa-btn amber" type="button" id="qa-report">
          <span class="qa-icon">📤</span>
          <span>تقرير اليوم</span>
        </button>
      </div>

      <div class="section-head">
        <h2>تحصيل كل هاتف / مساعد</h2>
        <button type="button" id="go-staff-btn">إدارة المستخدمين</button>
      </div>
      <div class="card">
        ${sum.staffBreakdown.length ? sum.staffBreakdown.map((st) => `
          <div class="staff-stat-row">
            <div class="staff-info">
              <div class="avatar-circle">${esc((st.name || '؟').replace(/^أ\.\s*/, '').charAt(0))}</div>
              <div>
                <div class="staff-name">${esc(st.name)}</div>
                <div class="staff-sub">${st.count} دفعة هذا الشهر • اليوم: ${formatMoney(st.todayTotal)} ج.م</div>
              </div>
            </div>
            <div class="staff-total">${formatMoney(st.monthTotal)} ج</div>
          </div>
        `).join('') : '<div class="help-text">لا يوجد مستخدمون بعد.</div>'}
      </div>

      <div class="section-head">
        <h2>آخر الدفعات المسجلة</h2>
        <button type="button" id="go-payments-btn">عرض الكل</button>
      </div>
      ${recent.length ? recent.map((p) => {
        const stu = getStudentById(p.student_id);
        return `
          <div class="payment-card" data-open-receipt="${esc(p.id)}" style="cursor:pointer;">
            <div class="payment-top">
              <div>
                <div class="student-name" style="font-size:14px;">${esc(stu ? stu.name : 'طالب محذوف')}</div>
                <div class="payment-meta">
                  <span>👤 ${esc(p.recorded_by_name)}</span>
                  <span>• ${esc(METHOD_LABELS[p.method] || p.method)}</span>
                  ${p.session_label ? `<span>• ${esc(p.session_label)}</span>` : ''}
                </div>
              </div>
              <div style="text-align:left;">
                <div class="payment-amount">+${formatMoney(p.amount)} ج</div>
                <div class="staff-sub">${esc(formatDateTime(p.paid_at))}</div>
              </div>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="card empty-state">
          <div class="empty-ico">🧾</div>
          <p>مفيش دفعات مسجلة لسه</p>
          <button class="btn btn-primary" type="button" id="empty-pay-btn">سجّل أول دفعة</button>
        </div>
      `}
    `;
  }

  function bindDashboard() {
    bindMonthBar();
    const bannerBtn = document.getElementById('banner-setup-btn');
    if (bannerBtn) bannerBtn.onclick = () => { ui.tab = 'more'; ui.moreSubTab = 'sync'; render(); };
    document.getElementById('qa-pay').onclick = () => openPaymentModal();
    document.getElementById('qa-attendance').onclick = () => { ui.tab = 'attendance'; render(); };
    document.getElementById('qa-report').onclick = () => shareDailyReport();
    document.getElementById('go-staff-btn').onclick = () => { ui.tab = 'more'; ui.moreSubTab = 'sync'; render(); };
    document.getElementById('go-payments-btn').onclick = () => { ui.tab = 'payments'; render(); };
    const emptyPay = document.getElementById('empty-pay-btn');
    if (emptyPay) emptyPay.onclick = () => openPaymentModal();
    document.querySelectorAll('[data-open-receipt]').forEach((el) => {
      el.onclick = () => openReceiptModal(el.dataset.openReceipt);
    });
  }

  function shareDailyReport() {
    const sum = computeMonthSummary(ui.month);
    const todayStr = new Date().toLocaleDateString('ar-EG');
    const lines = [
      `📊 *تقرير ${store.centerName}*`,
      `📅 اليوم: ${todayStr}`,
      `💰 تحصيل اليوم: ${formatMoney(sum.todayCollected)} ج.م`,
      `📆 إجمالي شهر ${formatMonthLabel(ui.month)}: ${formatMoney(sum.totalCollected)} ج.م`,
      `⏳ المتبقي للتحصيل: ${formatMoney(sum.totalRemaining)} ج.م`,
      `👥 دفعوا بالكامل: ${sum.paidCount} | متأخر/جزئي: ${sum.unpaidCount + sum.partialCount}`,
      ``,
      `*تحصيل المساعدين اليوم:*`,
      ...sum.staffBreakdown.map((s) => `- ${s.name}: ${formatMoney(s.todayTotal)} ج.م`)
    ];
    openModal(`
      <div class="sheet-header">
        <h3>تقرير اليوم الجاهز</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <div class="receipt-box" style="white-space:pre-line;font-size:13.5px;line-height:1.8;">${esc(lines.join('\n').replace(/\*/g, ''))}</div>
      <div class="btn-stack">
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl('', lines.join('\n'))}">إرسال عبر واتساب</a>
        <button class="btn btn-secondary" type="button" id="copy-report-btn">نسخ التقرير</button>
      </div>
    `);
    document.getElementById('copy-report-btn').onclick = () => copyText(lines.join('\n').replace(/\*/g, ''), 'تم نسخ التقرير');
  }

  // ------------------ TAB 2: STUDENTS ------------------
  function renderStudents() {
    const q = ui.studentSearch.trim().toLowerCase();
    const list = store.state.students
      .filter((s) => s.active !== false)
      .map((s) => ({ student: s, statusObj: getStudentMonthStatus(s, ui.month), group: getGroupById(s.group_id) }))
      .filter(({ student, statusObj }) => {
        if (ui.studentGroupFilter !== 'all' && student.group_id !== ui.studentGroupFilter) return false;
        if (ui.studentFilter === 'paid' && statusObj.status !== 'paid') return false;
        if (ui.studentFilter === 'partial' && statusObj.status !== 'partial') return false;
        if (ui.studentFilter === 'unpaid' && statusObj.status !== 'unpaid') return false;
        if (ui.studentFilter === 'session' && !statusObj.isSession) return false;
        if (q) {
          const hay = `${student.name} ${student.phone} ${student.parent_phone}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return `
      ${renderMonthBar()}

      <div class="search-box">
        <span class="search-ico">🔍</span>
        <input id="student-search-input" type="search" placeholder="ابحث باسم الطالب أو رقم الهاتف..." value="${esc(ui.studentSearch)}" />
      </div>

      <div class="chips-row">
        ${[
          ['all', 'الكل'],
          ['unpaid', 'متأخرين'],
          ['partial', 'دفع جزئي'],
          ['paid', 'دفعوا'],
          ['session', 'بالحصة']
        ].map(([k, lbl]) => `
          <button class="chip ${ui.studentFilter === k ? 'active' : ''}" data-stu-filter="${k}" type="button">${lbl}</button>
        `).join('')}
      </div>

      ${store.state.groups.length ? `
        <div class="chips-row">
          <button class="chip ${ui.studentGroupFilter === 'all' ? 'active' : ''}" data-grp-filter="all" type="button">كل المجموعات</button>
          ${store.state.groups.map((g) => `
            <button class="chip ${ui.studentGroupFilter === g.id ? 'active' : ''}" data-grp-filter="${esc(g.id)}" type="button">${esc(g.name)}</button>
          `).join('')}
        </div>
      ` : ''}

      <div class="section-head" style="margin-top:6px;">
        <h2>الطلبة (${list.length})</h2>
        <button type="button" id="add-stu-inline">+ إضافة طالب</button>
      </div>

      ${list.length ? list.map(({ student, statusObj, group }) => {
        const waText = statusObj.isSession
          ? `السلام عليكم ولي أمر الطالب/ة ${student.name}، تحية طيبة من ${store.centerName}. إجمالي المدفوع في شهر ${formatMonthLabel(ui.month)}: ${formatMoney(statusObj.paid)} ج.م.`
          : statusObj.remaining > 0
            ? `السلام عليكم ولي أمر الطالب/ة ${student.name}، تذكير لطيف بمصروفات شهر ${formatMonthLabel(ui.month)} في ${store.centerName}. المتبقي: ${formatMoney(statusObj.remaining)} ج.م (المدفوع: ${formatMoney(statusObj.paid)} ج.م). شكراً لتعاونكم.`
            : `السلام عليكم ولي أمر الطالب/ة ${student.name}، تم سداد مصروفات شهر ${formatMonthLabel(ui.month)} بالكامل (${formatMoney(statusObj.paid)} ج.م) في ${store.centerName}. شكراً لكم.`;

        return `
          <div class="student-card" data-stu-detail="${esc(student.id)}">
            <div class="student-top">
              <div>
                <div class="student-name">${esc(student.name)}</div>
                <div class="student-meta">
                  ${group ? `<span><span class="group-dot" style="background:${esc(group.color)}"></span> ${esc(group.name)}</span>` : '<span>بدون مجموعة</span>'}
                  <span>• ${student.billing_type === 'session' ? 'بالحصة' : 'شهري'}</span>
                </div>
              </div>
              <span class="status-badge ${statusObj.status}">${esc(statusObj.label)}</span>
            </div>

            <div class="student-bottom">
              <div class="fee-summary">
                ${statusObj.isSession
                  ? `قيمة الحصة: <strong>${formatMoney(student.monthly_fee)} ج</strong> • المدفوع: <strong>${formatMoney(statusObj.paid)} ج</strong>`
                  : `المطلوب: <strong>${formatMoney(statusObj.expected)} ج</strong> • المتبقي: <strong style="color:${statusObj.remaining > 0 ? 'var(--unpaid)' : 'var(--paid)'}">${formatMoney(statusObj.remaining)} ج</strong>`
                }
              </div>
              <div class="card-btns" onclick="event.stopPropagation()">
                <button class="btn-xs pay" type="button" data-quick-pay="${esc(student.id)}">دفع</button>
                <a class="btn-xs wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl(student.parent_phone || student.phone, waText)}" title="مراسلة واتساب">واتساب</a>
              </div>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="card empty-state">
          <div class="empty-ico">👨‍🎓</div>
          <p>لا يوجد طلبة مطابقين للبحث</p>
          <button class="btn btn-primary" type="button" id="empty-add-stu">إضافة طالب جديد</button>
        </div>
      `}
    `;
  }

  function bindStudents() {
    bindMonthBar();
    const search = document.getElementById('student-search-input');
    search.oninput = (e) => {
      ui.studentSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const inp = document.getElementById('student-search-input');
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    };
    document.querySelectorAll('[data-stu-filter]').forEach((b) => {
      b.onclick = () => { ui.studentFilter = b.dataset.stuFilter; render(); };
    });
    document.querySelectorAll('[data-grp-filter]').forEach((b) => {
      b.onclick = () => { ui.studentGroupFilter = b.dataset.grpFilter; render(); };
    });
    document.getElementById('add-stu-inline').onclick = () => openStudentModal();
    const emptyBtn = document.getElementById('empty-add-stu');
    if (emptyBtn) emptyBtn.onclick = () => openStudentModal();

    document.querySelectorAll('[data-quick-pay]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); openPaymentModal({ studentId: b.dataset.quickPay }); };
    });
    document.querySelectorAll('[data-stu-detail]').forEach((c) => {
      c.onclick = () => openStudentDetailModal(c.dataset.stuDetail);
    });
  }

  // ------------------ TAB: ATTENDANCE ------------------
  function getAttendanceRecord(studentId, dateKey) {
    return store.state.attendance.find((a) => a.student_id === studentId && a.attendance_date === dateKey) || null;
  }

  function renderAttendance() {
    const q = ui.attSearch.trim().toLowerCase();
    const list = store.state.students
      .filter((s) => s.active !== false)
      .filter((s) => ui.attGroupFilter === 'all' || s.group_id === ui.attGroupFilter)
      .filter((s) => !q || `${s.name} ${s.phone} ${s.parent_phone}`.toLowerCase().includes(q));

    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let pendingCount = 0;

    for (const s of list) {
      const rec = getAttendanceRecord(s.id, ui.attDate);
      if (!rec) pendingCount++;
      else if (rec.status === 'present') presentCount++;
      else if (rec.status === 'absent') absentCount++;
      else if (rec.status === 'late') lateCount++;
    }

    return `
      <div class="att-date-bar">
        <button type="button" id="att-prev-day" aria-label="اليوم السابق">‹</button>
        <div style="display:flex;flex-direction:column;align-items:center;">
          <input type="date" id="att-date-input" class="att-date-input" value="${esc(ui.attDate)}" />
          <div class="help-text" style="margin:0;">${esc(formatDateArabic(ui.attDate))}</div>
        </div>
        <button type="button" id="att-next-day" aria-label="اليوم التالي">›</button>
      </div>

      <div class="att-summary-bar">
        <div class="att-stat present">
          <div class="att-num">${presentCount + lateCount}</div>
          <div class="att-lbl">حاضر${lateCount ? ` (${lateCount} متأخر)` : ''}</div>
        </div>
        <div class="att-stat absent">
          <div class="att-num">${absentCount}</div>
          <div class="att-lbl">غائب</div>
        </div>
        <div class="att-stat pending">
          <div class="att-num">${pendingCount}</div>
          <div class="att-lbl">لم يُسجّل</div>
        </div>
      </div>

      <div class="btn-row" style="margin:0 0 10px;">
        <button class="btn btn-primary" type="button" id="att-mark-all-btn" style="padding:9px 10px;font-size:13px;">✅ تحضير الكل</button>
        <button class="btn btn-secondary" type="button" id="att-share-btn" style="padding:9px 10px;font-size:13px;">📤 تقرير الغياب</button>
      </div>

      <div class="search-box">
        <span class="search-ico">🔍</span>
        <input id="att-search-input" type="search" placeholder="ابحث باسم الطالب..." value="${esc(ui.attSearch)}" />
      </div>

      ${store.state.groups.length ? `
        <div class="chips-row">
          <button class="chip ${ui.attGroupFilter === 'all' ? 'active' : ''}" data-att-grp="all" type="button">كل المجموعات</button>
          ${store.state.groups.map((g) => `
            <button class="chip ${ui.attGroupFilter === g.id ? 'active' : ''}" data-att-grp="${esc(g.id)}" type="button">${esc(g.name)}</button>
          `).join('')}
        </div>
      ` : ''}

      <div class="section-head" style="margin-top:6px;">
        <h2>كشف الحضور (${list.length})</h2>
        ${ui.attDate !== window.getTodayDateKey() ? '<button type="button" id="att-go-today">الرجوع لليوم</button>' : ''}
      </div>

      ${list.length ? list.map((s) => {
        const rec = getAttendanceRecord(s.id, ui.attDate);
        const grp = getGroupById(s.group_id);
        const paySt = getStudentMonthStatus(s, ui.attDate.slice(0, 7));
        const stClass = rec ? `is-${rec.status}` : '';
        const absentWa = `السلام عليكم ولي أمر الطالب/ة ${s.name}، نحيطكم علماً بتغيّب الطالب/ة اليوم (${formatDateArabic(ui.attDate)})${grp ? ' عن حصة ' + grp.name : ''} في ${store.centerName}. للاطمئنان يرجى التواصل معنا.`;

        return `
          <div class="att-card ${stClass}">
            <div class="student-top">
              <div>
                <div class="student-name" style="font-size:14.5px;">${esc(s.name)}</div>
                <div class="student-meta">
                  ${grp ? `<span><span class="group-dot" style="background:${esc(grp.color)}"></span> ${esc(grp.name)}</span>` : '<span>بدون مجموعة</span>'}
                  ${rec ? `<span>• ${esc(rec.recorded_by_name)}</span>` : ''}
                </div>
              </div>
              <span class="status-badge ${paySt.status}" style="font-size:10.5px;">${esc(paySt.isSession ? 'بالحصة' : paySt.label)}</span>
            </div>

            <div class="att-toggle-row">
              <button type="button" class="att-btn present ${rec?.status === 'present' ? 'active' : ''}" data-att-set="${esc(s.id)}" data-att-val="present">حاضر</button>
              <button type="button" class="att-btn absent ${rec?.status === 'absent' ? 'active' : ''}" data-att-set="${esc(s.id)}" data-att-val="absent">غائب</button>
              <button type="button" class="att-btn late ${rec?.status === 'late' ? 'active' : ''}" data-att-set="${esc(s.id)}" data-att-val="late">متأخر</button>
            </div>

            ${(rec?.status === 'absent' || (paySt.isSession && (rec?.status === 'present' || rec?.status === 'late'))) ? `
              <div class="att-extra-row">
                <span>${rec?.status === 'absent' ? 'يمكنك إبلاغ ولي الأمر فوراً:' : 'طالب بنظام الحصة:'}</span>
                <div class="card-btns">
                  ${rec?.status === 'absent' ? `<a class="btn-xs wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl(s.parent_phone || s.phone, absentWa)}">إبلاغ واتساب</a>` : ''}
                  ${paySt.isSession ? `<button class="btn-xs pay" type="button" data-att-pay="${esc(s.id)}">دفع الحصة</button>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('') : `
        <div class="card empty-state">
          <div class="empty-ico">📋</div>
          <p>لا يوجد طلبة في هذه المجموعة</p>
        </div>
      `}
    `;
  }

  function bindAttendance() {
    document.getElementById('att-prev-day').onclick = () => { ui.attDate = shiftDate(ui.attDate, -1); render(); };
    document.getElementById('att-next-day').onclick = () => { ui.attDate = shiftDate(ui.attDate, 1); render(); };
    document.getElementById('att-date-input').onchange = (e) => { if (e.target.value) { ui.attDate = e.target.value; render(); } };
    const todayBtn = document.getElementById('att-go-today');
    if (todayBtn) todayBtn.onclick = () => { ui.attDate = window.getTodayDateKey(); render(); };

    const search = document.getElementById('att-search-input');
    search.oninput = (e) => {
      ui.attSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const inp = document.getElementById('att-search-input');
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    };

    document.querySelectorAll('[data-att-grp]').forEach((b) => {
      b.onclick = () => { ui.attGroupFilter = b.dataset.attGrp; render(); };
    });

    document.querySelectorAll('[data-att-set]').forEach((b) => {
      b.onclick = async () => {
        const stu = getStudentById(b.dataset.attSet);
        if (!stu) return;
        try {
          await store.setAttendance({
            student_id: stu.id,
            group_id: stu.group_id,
            attendance_date: ui.attDate,
            status: b.dataset.attVal
          });
        } catch (err) {
          toast('تعذر حفظ الحضور: ' + err.message, 'error');
        }
      };
    });

    document.querySelectorAll('[data-att-pay]').forEach((b) => {
      b.onclick = () => openPaymentModal({ studentId: b.dataset.attPay });
    });

    document.getElementById('att-mark-all-btn').onclick = async () => {
      const q = ui.attSearch.trim().toLowerCase();
      const list = store.state.students
        .filter((s) => s.active !== false)
        .filter((s) => ui.attGroupFilter === 'all' || s.group_id === ui.attGroupFilter)
        .filter((s) => !q || `${s.name} ${s.phone} ${s.parent_phone}`.toLowerCase().includes(q));
      if (!list.length) return;
      try {
        await store.bulkMarkPresent(list, ui.attDate);
        toast(`تم تسجيل حضور ${list.length} طالب ✅`, 'success');
      } catch (err) {
        toast('تعذر التحضير الجماعي: ' + err.message, 'error');
      }
    };

    document.getElementById('att-share-btn').onclick = () => shareAttendanceReport();
  }

  function shareAttendanceReport() {
    const list = store.state.students
      .filter((s) => s.active !== false)
      .filter((s) => ui.attGroupFilter === 'all' || s.group_id === ui.attGroupFilter);
    const grp = ui.attGroupFilter !== 'all' ? getGroupById(ui.attGroupFilter) : null;

    const present = [];
    const absent = [];
    const late = [];
    for (const s of list) {
      const rec = getAttendanceRecord(s.id, ui.attDate);
      if (!rec) continue;
      if (rec.status === 'present') present.push(s.name);
      else if (rec.status === 'late') late.push(s.name);
      else if (rec.status === 'absent') absent.push(s.name);
    }

    const lines = [
      `📋 *تقرير الحضور والغياب — ${store.centerName}*`,
      `📅 ${formatDateArabic(ui.attDate)}`,
      grp ? `📚 المجموعة: ${grp.name}` : '📚 كل المجموعات',
      `✅ حاضر: ${present.length}${late.length ? ` | ⏰ متأخر: ${late.length}` : ''}`,
      `❌ غائب: ${absent.length}`,
      absent.length ? `\n*قائمة الغياب:*\n${absent.map((n, i) => `${i + 1}. ${n}`).join('\n')}` : '\n🎉 لا يوجد غياب اليوم!'
    ];

    openModal(`
      <div class="sheet-header">
        <h3>تقرير الحضور والغياب</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <div class="receipt-box" style="white-space:pre-line;font-size:13.5px;line-height:1.8;">${esc(lines.join('\n').replace(/\*/g, ''))}</div>
      <div class="btn-stack">
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl('', lines.join('\n'))}">إرسال على واتساب</a>
        <button class="btn btn-secondary" type="button" id="copy-att-report">نسخ التقرير</button>
      </div>
    `);
    document.getElementById('copy-att-report').onclick = () => copyText(lines.join('\n').replace(/\*/g, ''), 'تم نسخ تقرير الغياب');
  }

  // ------------------ TAB 3: PAYMENTS ------------------
  function renderPayments() {
    const q = ui.paymentSearch.trim().toLowerCase();
    const list = store.state.payments.filter((p) => {
      if (p.period_month !== ui.month) return false;
      if (ui.paymentStaffFilter !== 'all' && p.recorded_by_id !== ui.paymentStaffFilter) return false;
      if (q) {
        const stu = getStudentById(p.student_id);
        const hay = `${stu ? stu.name : ''} ${p.recorded_by_name} ${p.notes} ${p.session_label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = list.reduce((s, p) => s + Number(p.amount || 0), 0);

    return `
      ${renderMonthBar()}

      <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;">
        <div>
          <div class="staff-sub">إجمالي المعروض (${list.length} دفعة)</div>
          <div style="font-size:21px;font-weight:800;color:var(--primary);">${formatMoney(total)} ج.م</div>
        </div>
        <button class="btn-xs ghost" id="export-csv-btn" type="button" style="padding:8px 12px;">📥 تصدير Excel</button>
      </div>

      <div class="search-box">
        <span class="search-ico">🔍</span>
        <input id="pay-search-input" type="search" placeholder="ابحث باسم الطالب أو المساعد أو ملاحظة..." value="${esc(ui.paymentSearch)}" />
      </div>

      <div class="chips-row">
        <button class="chip ${ui.paymentStaffFilter === 'all' ? 'active' : ''}" data-pay-staff="all" type="button">كل المساعدين</button>
        ${store.state.staff_members.map((stf) => `
          <button class="chip ${ui.paymentStaffFilter === stf.id ? 'active' : ''}" data-pay-staff="${esc(stf.id)}" type="button">${esc(stf.name)}</button>
        `).join('')}
      </div>

      ${list.length ? list.map((p) => {
        const stu = getStudentById(p.student_id);
        const grp = stu ? getGroupById(stu.group_id) : null;
        return `
          <div class="payment-card">
            <div class="payment-top">
              <div>
                <div class="student-name" style="font-size:14.5px;">${esc(stu ? stu.name : 'طالب محذوف')}</div>
                <div class="payment-meta">
                  ${grp ? `<span>${esc(grp.name)}</span>` : ''}
                  <span>• ${esc(METHOD_LABELS[p.method] || p.method)}</span>
                  ${p.session_label ? `<span>• ${esc(p.session_label)}</span>` : ''}
                </div>
                <div class="payment-meta">
                  <span>👤 ${esc(p.recorded_by_name)}</span>
                  <span>• ${esc(formatDateTime(p.paid_at))}</span>
                </div>
                ${p.notes ? `<div class="help-text" style="margin-top:4px;">📝 ${esc(p.notes)}</div>` : ''}
              </div>
              <div class="payment-amount">+${formatMoney(p.amount)} ج</div>
            </div>
            <div class="payment-actions">
              <button class="btn-xs pay" type="button" data-receipt="${esc(p.id)}">إيصال</button>
              <button class="btn-xs wa" type="button" data-wa-receipt="${esc(p.id)}">واتساب</button>
              <button class="btn-xs danger" type="button" data-del-pay="${esc(p.id)}" style="margin-right:auto;">حذف</button>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="card empty-state">
          <div class="empty-ico">💳</div>
          <p>لا توجد دفعات مسجلة في هذا الشهر</p>
          <button class="btn btn-primary" type="button" id="empty-add-pay">تسجيل دفعة الآن</button>
        </div>
      `}
    `;
  }

  function bindPayments() {
    bindMonthBar();
    const search = document.getElementById('pay-search-input');
    search.oninput = (e) => {
      ui.paymentSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const inp = document.getElementById('pay-search-input');
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    };
    document.querySelectorAll('[data-pay-staff]').forEach((b) => {
      b.onclick = () => { ui.paymentStaffFilter = b.dataset.payStaff; render(); };
    });
    document.getElementById('export-csv-btn').onclick = exportPaymentsCSV;
    const emptyAdd = document.getElementById('empty-add-pay');
    if (emptyAdd) emptyAdd.onclick = () => openPaymentModal();

    document.querySelectorAll('[data-receipt]').forEach((b) => {
      b.onclick = () => openReceiptModal(b.dataset.receipt);
    });
    document.querySelectorAll('[data-wa-receipt]').forEach((b) => {
      b.onclick = () => {
        const p = store.state.payments.find((x) => x.id === b.dataset.waReceipt);
        if (!p) return;
        const stu = getStudentById(p.student_id);
        window.open(buildWhatsAppUrl(stu ? (stu.parent_phone || stu.phone) : '', buildReceiptText(p)), '_blank');
      };
    });
    document.querySelectorAll('[data-del-pay]').forEach((b) => {
      b.onclick = () => {
        requirePinIfProtected('حذف دفعة مالية', async () => {
          if (!confirm('هل أنت متأكد من حذف هذه الدفعة؟')) return;
          try {
            await store.deletePayment(b.dataset.delPay);
            toast('تم حذف الدفعة', 'success');
          } catch (err) {
            toast('فشل الحذف: ' + err.message, 'error');
          }
        });
      };
    });
  }

  function exportPaymentsCSV() {
    const rows = [['اسم الطالب', 'المجموعة', 'المبلغ (ج.م)', 'الخصم', 'الشهر', 'الحصة', 'طريقة الدفع', 'سجلها', 'التاريخ والوقت', 'ملاحظات']];
    const filtered = store.state.payments.filter((p) => p.period_month === ui.month);
    for (const p of filtered) {
      const stu = getStudentById(p.student_id);
      const grp = stu ? getGroupById(stu.group_id) : null;
      rows.push([
        stu ? stu.name : 'طالب محذوف',
        grp ? grp.name : '',
        p.amount,
        p.discount || 0,
        p.period_month,
        p.session_label || '',
        METHOD_LABELS[p.method] || p.method,
        p.recorded_by_name,
        formatDateTime(p.paid_at),
        p.notes || ''
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `مصروفات-${ui.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('تم تصدير ملف Excel بنجاح', 'success');
  }

  // ------------------ TAB 4: GROUPS & SETTINGS ------------------
  function renderMore() {
    return `
      <div class="sub-tabs">
        <button class="sub-tab ${ui.moreSubTab === 'sync' ? 'active' : ''}" type="button" data-more-tab="sync">الربط والمستخدمون</button>
        <button class="sub-tab ${ui.moreSubTab === 'groups' ? 'active' : ''}" type="button" data-more-tab="groups">المجموعات (${store.state.groups.length})</button>
      </div>
      ${ui.moreSubTab === 'groups' ? renderGroupsSection() : renderSyncSection()}
    `;
  }

  function renderGroupsSection() {
    return `
      <div class="section-head" style="margin-top:4px;">
        <h2>المجموعات / الصفوف</h2>
        <button type="button" id="add-group-btn">+ مجموعة جديدة</button>
      </div>
      ${store.state.groups.length ? store.state.groups.map((g) => {
        const count = store.state.students.filter((s) => s.active !== false && s.group_id === g.id).length;
        return `
          <div class="group-card" style="border-right-color:${esc(g.color)};">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div class="student-name">${esc(g.name)}</div>
                <div class="student-meta">
                  ${g.stage ? `<span>${esc(g.stage)}</span>` : ''}
                  <span>• ${g.billing_type === 'session' ? 'بالحصة' : 'شهري'}: ${formatMoney(g.default_fee)} ج.م</span>
                </div>
                ${g.schedule ? `<div class="help-text">🕒 ${esc(g.schedule)}</div>` : ''}
              </div>
              <span class="status-badge session">${count} طالب</span>
            </div>
            <div class="payment-actions">
              <button class="btn-xs ghost" type="button" data-edit-grp="${esc(g.id)}">تعديل</button>
              <button class="btn-xs danger" type="button" data-del-grp="${esc(g.id)}" style="margin-right:auto;">حذف</button>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="card empty-state">
          <div class="empty-ico">📚</div>
          <p>لم تقم بإضافة مجموعات بعد</p>
          <button class="btn btn-primary" type="button" id="empty-add-grp">إضافة أول مجموعة</button>
        </div>
      `}
    `;
  }

  function renderSyncSection() {
    const active = store.getActiveStaff();
    const statusClass = store.syncStatus === 'live' ? 'live' : (store.syncStatus === 'error' ? 'error' : 'demo');
    const statusText = store.syncStatus === 'live'
      ? `✅ متصل لحظياً بـ Supabase — كود السنتر: ${store.settings.workspaceId}`
      : store.syncStatus === 'error'
        ? `⚠️ تعذر الاتصال: ${store.lastError}`
        : `🧪 وضع تجريبي محلي — اربط Supabase ليظهر التغيير تلقائياً على كل الهواتف.`;

    return `
      <!-- اسم السنتر / المدرس -->
      <div class="card">
        <div class="section-head" style="margin:0 0 8px;"><h2>اسم السنتر / المدرس</h2></div>
        <form id="center-name-form" style="display:flex;gap:8px;">
          <input name="centerName" value="${esc(store.centerName)}" placeholder="مثال: سنتر النور التعليمي" style="flex:1;border:1.5px solid var(--border);border-radius:11px;padding:9px 11px;background:var(--surface-2);" />
          <button class="btn btn-primary" type="submit" style="width:auto;padding:9px 14px;">حفظ</button>
        </form>
      </div>

      <!-- المستخدم الحالي على هذا الهاتف -->
      <div class="card">
        <div class="section-head" style="margin:0 0 8px;">
          <h2>مين اللي بيستخدم الموبايل ده؟</h2>
          <button type="button" id="add-staff-btn">+ إضافة مساعد</button>
        </div>
        ${store.state.staff_members.map((stf) => `
          <div class="staff-stat-row">
            <div class="staff-info" style="cursor:pointer;flex:1;" data-pick-staff="${esc(stf.id)}">
              <div class="avatar-circle" style="${active && active.id === stf.id ? 'background:var(--primary);color:#fff;' : ''}">
                ${active && active.id === stf.id ? '✓' : esc((stf.name || '؟').replace(/^أ\.\s*/, '').charAt(0))}
              </div>
              <div>
                <div class="staff-name">${esc(stf.name)}</div>
                <div class="staff-sub">${stf.role === 'admin' ? 'مدير' : 'مساعد'} ${stf.pin ? '• محمي برقم سري' : ''}</div>
              </div>
            </div>
            <div class="card-btns">
              <button class="btn-xs ghost" type="button" data-edit-staff="${esc(stf.id)}">تعديل</button>
              ${store.state.staff_members.length > 1 ? `<button class="btn-xs danger" type="button" data-del-staff="${esc(stf.id)}">حذف</button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      <!-- ربط Supabase -->
      <div class="card">
        <div class="section-head" style="margin:0 0 8px;"><h2>ربط الهواتف لحظياً (Supabase مجاني)</h2></div>
        <div class="status-box ${statusClass}">${esc(statusText)}</div>

        <ol class="steps-list">
          <li>افتح موقع <strong>supabase.com</strong> واعمل حساب ومشروع مجاني.</li>
          <li>ادخل على <strong>SQL Editor</strong> والصق الكود (اضغط زر "نسخ كود القاعدة" تحت) ثم اضغط <strong>Run</strong>.</li>
          <li>ادخل على <strong>Project Settings → API</strong> وانسخ <strong>Project URL</strong> و <strong>anon key</strong> هنا.</li>
          <li>اضغط <strong>حفظ والاتصال الآن</strong> — وأي تغيير هيسمّع تلقائياً على كل الموبايلات!</li>
        </ol>

        <form id="supabase-form">
          <div class="form-group">
            <label>رابط المشروع (Project URL)</label>
            <input name="supabaseUrl" dir="ltr" value="${esc(store.settings.supabaseUrl)}" placeholder="https://xxxxxx.supabase.co" />
          </div>
          <div class="form-group">
            <label>مفتاح الربط (anon public key)</label>
            <input name="supabaseAnonKey" dir="ltr" value="${esc(store.settings.supabaseAnonKey)}" placeholder="eyJhbGciOi..." />
          </div>
          <div class="form-group">
            <label>كود السنتر (اختياري)</label>
            <input name="workspaceId" dir="ltr" value="${esc(store.settings.workspaceId)}" placeholder="default" />
            <div class="help-text">كل الهواتف اللي هتدخل نفس الكود هتشوف نفس الطلبة والمصروفات.</div>
          </div>
          <div class="btn-stack">
            <button class="btn btn-primary" type="submit" id="connect-sb-btn">حفظ والاتصال الآن</button>
            <div class="btn-row" style="margin-top:0;">
              <button class="btn btn-outline" type="button" id="copy-sql-btn">نسخ كود القاعدة</button>
              <button class="btn btn-secondary" type="button" id="share-setup-btn" ${store.mode !== 'supabase' ? 'disabled' : ''}>رابط لباقي الهواتف</button>
            </div>
            ${store.mode === 'supabase' ? `
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary" type="button" id="seed-cloud-btn">رفع بيانات تجريبية</button>
                <button class="btn btn-danger" type="button" id="disconnect-sb-btn">فصل والرجوع للتجريبي</button>
              </div>
            ` : ''}
          </div>
        </form>
      </div>

      <!-- النسخ الاحتياطي -->
      <div class="card">
        <div class="section-head" style="margin:0 0 8px;"><h2>نسخة احتياطية من البيانات</h2></div>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn btn-secondary" type="button" id="export-json-btn">تحميل نسخة</button>
          <label class="btn btn-secondary" style="margin:0;cursor:pointer;">
            استعادة نسخة
            <input id="import-json-input" type="file" accept=".json,application/json" style="display:none;" />
          </label>
        </div>
      </div>
    `;
  }

  function bindMore() {
    document.querySelectorAll('[data-more-tab]').forEach((b) => {
      b.onclick = () => { ui.moreSubTab = b.dataset.moreTab; render(); };
    });

    if (ui.moreSubTab === 'groups') {
      const addBtn = document.getElementById('add-group-btn');
      if (addBtn) addBtn.onclick = () => openGroupModal();
      const emptyBtn = document.getElementById('empty-add-grp');
      if (emptyBtn) emptyBtn.onclick = () => openGroupModal();
      document.querySelectorAll('[data-edit-grp]').forEach((b) => {
        b.onclick = () => openGroupModal(getGroupById(b.dataset.editGrp));
      });
      document.querySelectorAll('[data-del-grp]').forEach((b) => {
        b.onclick = () => {
          requirePinIfProtected('حذف مجموعة', async () => {
            if (!confirm('حذف المجموعة؟ لن يُحذف الطلبة بل سيصبحون بدون مجموعة.')) return;
            await store.deleteGroup(b.dataset.delGrp);
            toast('تم حذف المجموعة', 'success');
          });
        };
      });
      return;
    }

    document.getElementById('center-name-form').onsubmit = (e) => {
      e.preventDefault();
      store.setCenterName(new FormData(e.target).get('centerName'));
      toast('تم حفظ الاسم', 'success');
    };

    document.getElementById('add-staff-btn').onclick = () => openStaffModal();
  document.querySelectorAll('[data-pick-staff]').forEach((el) => {
  el.onclick = () => {
    const targetId = el.dataset.pickStaff;
    const targetStaff = (store.state.staff_members || []).find((s) => String(s.id) === String(targetId));
    verifyStaffSwitch(targetStaff, () => {
      store.setActiveStaff(targetId);
      const stf = store.getActiveStaff();
      toast(`تم التبديل إلى ${stf ? stf.name : ''}`, 'success');
      renderAll(); // لو عندك دالة إعادة رسم الواجهة؛ وإلا اترك سطور التحديث الموجودة كما هي
    });
  };
});
    document.querySelectorAll('[data-edit-staff]').forEach((b) => {
      b.onclick = () => {
        const s = store.state.staff_members.find((x) => x.id === b.dataset.editStaff);
        openStaffModal(s);
      };
    });
    document.querySelectorAll('[data-del-staff]').forEach((b) => {
      b.onclick = () => {
        requirePinIfProtected('حذف مستخدم', async () => {
          if (!confirm('هل تريد حذف هذا المستخدم؟')) return;
          try {
            await store.deleteStaff(b.dataset.delStaff);
            toast('تم حذف المستخدم', 'success');
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      };
    });

    document.getElementById('copy-sql-btn').onclick = () => copyText(SQL_SCHEMA_COPY, 'تم نسخ كود قاعدة البيانات — الصقه في SQL Editor');

    document.getElementById('supabase-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const url = String(fd.get('supabaseUrl') || '').trim();
      const key = String(fd.get('supabaseAnonKey') || '').trim();
      const ws = String(fd.get('workspaceId') || 'default').trim() || 'default';
      if (!url || !key) {
        toast('يرجى إدخال Project URL و anon key', 'error');
        return;
      }
      const btn = document.getElementById('connect-sb-btn');
      btn.disabled = true;
      btn.textContent = 'جاري الاتصال...';
      store.saveSettings({ supabaseUrl: url, supabaseAnonKey: key, workspaceId: ws });
      const ok = await store.connectSupabase();
      if (ok) toast('تم الربط والمزامنة اللحظية بنجاح! 🎉', 'success', 4000);
      else toast('فشل الاتصال: ' + store.lastError, 'error', 4500);
    };

    const shareBtn = document.getElementById('share-setup-btn');
    if (shareBtn) {
      shareBtn.onclick = () => {
        const link = store.buildShareSetupLink();
        if (!link) return;
        openModal(`
          <div class="sheet-header">
            <h3>رابط ربط باقي الهواتف</h3>
            <button class="close-btn" data-close>×</button>
          </div>
          <p class="help-text" style="margin-bottom:10px;">
            افتح هذا الرابط على أي موبايل تاني (أو ابعته للمساعد على واتساب) وهيتصل بنفس الدفتر تلقائياً في ثانية!
          </p>
          <div class="form-group">
            <textarea rows="4" readonly dir="ltr" style="font-size:11.5px;">${esc(link)}</textarea>
          </div>
          <div class="btn-stack">
            <a class="btn btn-wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl('', `رابط ربط تطبيق ${store.centerName}:\n${link}`)}">إرسال على واتساب</a>
            <button class="btn btn-primary" type="button" id="copy-setup-link">نسخ الرابط</button>
          </div>
        `);
        document.getElementById('copy-setup-link').onclick = () => copyText(link, 'تم نسخ رابط الربط');
      };
    }

    const seedBtn = document.getElementById('seed-cloud-btn');
    if (seedBtn) {
      seedBtn.onclick = async () => {
        if (!confirm('سيتم إضافة مجموعات وطلبة تجريبيين على السحابة للتجربة. متابعة؟')) return;
        try {
          await store.seedDemoToSupabase();
          toast('تم رفع البيانات التجريبية للسحابة', 'success');
        } catch (err) {
          toast('خطأ: ' + err.message, 'error');
        }
      };
    }

    const discBtn = document.getElementById('disconnect-sb-btn');
    if (discBtn) {
      discBtn.onclick = () => {
        if (!confirm('هل تريد فصل Supabase والعودة للوضع التجريبي؟ (لن تُحذف البيانات على السحابة)')) return;
        store.clearSupabaseSettings();
        toast('تم العودة للوضع التجريبي');
      };
    }

    document.getElementById('export-json-btn').onclick = () => {
      const blob = new Blob([store.exportBackupJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `نسخة-احتياطية-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('تم تحميل النسخة الاحتياطية', 'success');
    };

    document.getElementById('import-json-input').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        await store.importBackupJSON(text);
        toast('تم استعادة النسخة الاحتياطية بنجاح', 'success');
      } catch (err) {
        toast('خطأ في قراءة الملف: ' + err.message, 'error');
      }
      e.target.value = '';
    };
  }

  // ------------------ MODALS ------------------
  function openModal(innerHtml) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-sheet" onclick="event.stopPropagation()">
          <div class="sheet-handle"></div>
          ${innerHtml}
        </div>
      </div>
    `;
    document.getElementById('modal-backdrop').onclick = closeModal;
    root.querySelectorAll('[data-close]').forEach((b) => { b.onclick = closeModal; });
  }

  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
  }

  function openSwitchStaffModal() {
    const active = store.getActiveStaff();
    openModal(`
      <div class="sheet-header">
        <h3>اختر المستخدم على هذا الهاتف</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <p class="help-text" style="margin-bottom:10px;">أي دفعة تسجلها من الموبايل ده هتتحفظ باسم الشخص المختار.</p>
      ${store.state.staff_members.map((s) => `
        <div class="staff-stat-row" style="cursor:pointer;" data-switch-to="${esc(s.id)}">
          <div class="staff-info">
            <div class="avatar-circle" style="${active && active.id === s.id ? 'background:var(--primary);color:#fff;' : ''}">
              ${active && active.id === s.id ? '✓' : esc((s.name || '؟').replace(/^أ\.\s*/, '').charAt(0))}
            </div>
            <div>
              <div class="staff-name">${esc(s.name)}</div>
              <div class="staff-sub">${s.role === 'admin' ? 'مدير' : 'مساعد'}</div>
            </div>
          </div>
          ${active && active.id === s.id ? '<span class="status-badge paid">مفعّل</span>' : ''}
        </div>
      `).join('')}
      <div class="btn-stack">
        <button class="btn btn-secondary" type="button" id="modal-manage-staff">إدارة المستخدمين وإضافة مساعد</button>
      </div>
    `);
    document.querySelectorAll('[data-switch-to]').forEach((el) => {
      el.onclick = () => {
        store.setActiveStaff(el.dataset.switchTo);
        closeModal();
        toast(`تم التبديل إلى: ${store.getActiveStaff().name}`, 'success');
      };
    });
    document.getElementById('modal-manage-staff').onclick = () => {
      closeModal();
      ui.tab = 'more';
      ui.moreSubTab = 'sync';
      render();
    };
  }

  function openPaymentModal(opts = {}) {
    const students = store.state.students.filter((s) => s.active !== false);
    if (!students.length) {
      toast('أضف طالباً أولاً قبل تسجيل الدفعة', 'error');
      openStudentModal();
      return;
    }

    const selectedId = opts.studentId || students[0].id;
    const stu = getStudentById(selectedId) || students[0];
    const statusObj = getStudentMonthStatus(stu, ui.month);
    const defaultAmt = statusObj.isSession ? stu.monthly_fee : (statusObj.remaining > 0 ? statusObj.remaining : statusObj.expected);
    let selectedMethod = 'cash';

    openModal(`
      <div class="sheet-header">
        <h3>تسجيل دفعة جديدة</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <form id="payment-form">
        <div class="form-group">
          <label>الطالب</label>
          <select name="student_id" id="pay-student-select" required>
            ${students.map((s) => {
              const g = getGroupById(s.group_id);
              return `<option value="${esc(s.id)}" ${s.id === stu.id ? 'selected' : ''}>${esc(s.name)}${g ? ' — ' + esc(g.name) : ''}</option>`;
            }).join('')}
          </select>
          <div class="help-text" id="pay-student-hint"></div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>المبلغ المدفوع (ج.م)</label>
            <input type="number" step="0.01" min="0" name="amount" id="pay-amount-input" value="${defaultAmt}" required />
          </div>
          <div class="form-group">
            <label>عن شهر</label>
            <input type="month" name="period_month" id="pay-month-input" value="${ui.month}" required />
          </div>
        </div>

        <div class="form-group" id="pay-session-wrap" style="display:${stu.billing_type === 'session' ? 'block' : 'none'};">
          <label>اسم / رقم الحصة (اختياري)</label>
          <input type="text" name="session_label" placeholder="مثال: حصة 2 - مراجعة" />
        </div>

        <div class="form-group">
          <label>طريقة الدفع</label>
          <div class="method-pills">
            <button type="button" class="method-pill active" data-method="cash">💵 كاش</button>
            <button type="button" class="method-pill" data-method="vodafone_cash">📱 فودافون كاش</button>
            <button type="button" class="method-pill" data-method="instapay">⚡ إنستاباي</button>
          </div>
        </div>

        <div class="form-group">
          <label>ملاحظة (اختياري)</label>
          <input type="text" name="notes" placeholder="مثال: باقي 50 جنيه الأسبوع القادم" />
        </div>

        <button class="btn btn-primary" type="submit" id="save-pay-btn">حفظ وإصدار إيصال</button>
      </form>
    `);

    const stuSel = document.getElementById('pay-student-select');
    const monthInp = document.getElementById('pay-month-input');
    const amtInp = document.getElementById('pay-amount-input');
    const hint = document.getElementById('pay-student-hint');
    const sessWrap = document.getElementById('pay-session-wrap');

    function updateHint() {
      const s = getStudentById(stuSel.value);
      if (!s) return;
      const st = getStudentMonthStatus(s, monthInp.value);
      sessWrap.style.display = s.billing_type === 'session' ? 'block' : 'none';
      if (st.isSession) {
        hint.textContent = `نظام بالحصة (${formatMoney(s.monthly_fee)} ج.م للحصة) — دفع ${st.sessionsCount} حصة هذا الشهر.`;
        amtInp.value = s.monthly_fee;
      } else {
        hint.textContent = `المطلوب: ${formatMoney(st.expected)} ج • المدفوع: ${formatMoney(st.paid)} ج • المتبقي: ${formatMoney(st.remaining)} ج`;
        amtInp.value = st.remaining > 0 ? st.remaining : st.expected;
      }
    }
    updateHint();
    stuSel.onchange = updateHint;
    monthInp.onchange = updateHint;

    document.querySelectorAll('.method-pill').forEach((pill) => {
      pill.onclick = () => {
        selectedMethod = pill.dataset.method;
        document.querySelectorAll('.method-pill').forEach((x) => x.classList.toggle('active', x === pill));
      };
    });

    document.getElementById('payment-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const s = getStudentById(fd.get('student_id'));
      const btn = document.getElementById('save-pay-btn');
      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';
      try {
        const saved = await store.savePayment({
          student_id: fd.get('student_id'),
          amount: Number(fd.get('amount')),
          billing_type: s ? s.billing_type : 'monthly',
          period_month: fd.get('period_month'),
          session_label: fd.get('session_label') || '',
          method: selectedMethod,
          notes: fd.get('notes') || ''
        });
        toast('تم تسجيل الدفعة بنجاح', 'success');
        openReceiptModal(saved.id);
      } catch (err) {
        toast('فشل الحفظ: ' + err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'حفظ وإصدار إيصال';
      }
    };
  }

  function buildReceiptText(payment) {
    const stu = getStudentById(payment.student_id);
    const grp = stu ? getGroupById(stu.group_id) : null;
    const statusObj = stu ? getStudentMonthStatus(stu, payment.period_month) : null;
    const lines = [
      `✅ *إيصال دفع مصروفات — ${store.centerName}*`,
      `━━━━━━━━━━━━━━`,
      `👨‍🎓 الطالب: ${stu ? stu.name : 'غير محدد'}`,
      grp ? `📚 المجموعة: ${grp.name}` : '',
      `💵 المبلغ المدفوع: *${formatMoney(payment.amount)} ج.م*`,
      `📆 عن شهر: ${formatMonthLabel(payment.period_month)}${payment.session_label ? ' (' + payment.session_label + ')' : ''}`,
      statusObj && !statusObj.isSession ? `📌 المتبقي للشهر: ${formatMoney(statusObj.remaining)} ج.م` : '',
      `💳 طريقة الدفع: ${METHOD_LABELS[payment.method] || payment.method}`,
      `👤 استلمها: ${payment.recorded_by_name}`,
      `🕒 التاريخ: ${formatDateTime(payment.paid_at)}`,
      payment.notes ? `📝 ملاحظات: ${payment.notes}` : '',
      `━━━━━━━━━━━━━━`,
      `رقم الإيصال: #${String(payment.id).slice(0, 8).toUpperCase()}`
    ].filter(Boolean);
    return lines.join('\n');
  }

  function openReceiptModal(paymentId) {
    const p = store.state.payments.find((x) => x.id === paymentId);
    if (!p) return;
    const stu = getStudentById(p.student_id);
    const grp = stu ? getGroupById(stu.group_id) : null;
    const statusObj = stu ? getStudentMonthStatus(stu, p.period_month) : null;
    const waText = buildReceiptText(p);

    openModal(`
      <div class="sheet-header">
        <h3>إيصال الدفع</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <div class="receipt-box">
        <div class="receipt-head">
          <div class="receipt-check">✓</div>
          <h4>${esc(store.centerName)}</h4>
          <div class="staff-sub">إيصال رقم #${esc(String(p.id).slice(0, 8).toUpperCase())}</div>
          <div class="receipt-amount">${formatMoney(p.amount)} ج.م</div>
        </div>
        <div class="receipt-row"><span>الطالب</span><span>${esc(stu ? stu.name : 'محذوف')}</span></div>
        ${grp ? `<div class="receipt-row"><span>المجموعة</span><span>${esc(grp.name)}</span></div>` : ''}
        <div class="receipt-row"><span>عن شهر</span><span>${esc(formatMonthLabel(p.period_month))}${p.session_label ? ' • ' + esc(p.session_label) : ''}</span></div>
        ${statusObj && !statusObj.isSession ? `<div class="receipt-row"><span>المتبقي للشهر</span><span style="color:${statusObj.remaining > 0 ? 'var(--unpaid)' : 'var(--paid)'}">${formatMoney(statusObj.remaining)} ج.م</span></div>` : ''}
        <div class="receipt-row"><span>طريقة الدفع</span><span>${esc(METHOD_LABELS[p.method] || p.method)}</span></div>
        <div class="receipt-row"><span>المستلم (الهاتف)</span><span>${esc(p.recorded_by_name)}</span></div>
        <div class="receipt-row"><span>التاريخ والوقت</span><span>${esc(formatDateTime(p.paid_at))}</span></div>
        ${p.notes ? `<div class="receipt-row"><span>ملاحظات</span><span>${esc(p.notes)}</span></div>` : ''}
      </div>
      <div class="btn-stack no-print">
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${buildWhatsAppUrl(stu ? (stu.parent_phone || stu.phone) : '', waText)}">📤 إرسال الإيصال على واتساب</a>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn btn-secondary" type="button" id="copy-rcpt-btn">نسخ النص</button>
          <button class="btn btn-secondary" type="button" onclick="window.print()">طباعة</button>
        </div>
      </div>
    `);
    document.getElementById('copy-rcpt-btn').onclick = () => copyText(waText.replace(/\*/g, ''), 'تم نسخ الإيصال');
  }

  function openStudentModal(student = null) {
    const isEdit = !!student;
    const groups = store.state.groups;
    const defaultGrp = groups[0] || null;

    openModal(`
      <div class="sheet-header">
        <h3>${isEdit ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد'}</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <form id="student-form">
        <div class="form-group">
          <label>اسم الطالب</label>
          <input name="name" required value="${esc(student?.name || '')}" placeholder="مثال: محمد أحمد علي" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>هاتف الطالب</label>
            <input name="phone" type="tel" value="${esc(student?.phone || '')}" placeholder="010..." />
          </div>
          <div class="form-group">
            <label>هاتف ولي الأمر (واتساب)</label>
            <input name="parent_phone" type="tel" value="${esc(student?.parent_phone || '')}" placeholder="010..." />
          </div>
        </div>
        <div class="form-group">
          <label>المجموعة / الصف</label>
          <select name="group_id" id="stu-group-select">
            <option value="">بدون مجموعة</option>
            ${groups.map((g) => `<option value="${esc(g.id)}" ${student?.group_id === g.id ? 'selected' : ''}>${esc(g.name)} (${formatMoney(g.default_fee)} ج)</option>`).join('')}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>نظام الدفع</label>
            <select name="billing_type" id="stu-billing-select">
              <option value="monthly" ${(student?.billing_type || defaultGrp?.billing_type) === 'monthly' ? 'selected' : ''}>شهري</option>
              <option value="session" ${(student?.billing_type || defaultGrp?.billing_type) === 'session' ? 'selected' : ''}>بالحصة</option>
            </select>
          </div>
          <div class="form-group">
            <label>المصروفات (ج.م)</label>
            <input type="number" step="0.01" min="0" name="monthly_fee" id="stu-fee-input" required value="${student ? student.monthly_fee : (defaultGrp?.default_fee || 200)}" />
          </div>
        </div>
        <div class="form-group">
          <label>خصم ثابت للطالب (ج.م) — اختياري</label>
          <input type="number" step="0.01" min="0" name="discount" value="${student?.discount || 0}" />
        </div>
        <div class="form-group">
          <label>ملاحظات</label>
          <input name="notes" value="${esc(student?.notes || '')}" placeholder="مثال: خصم أخوة / موعد خاص" />
        </div>
        <button class="btn btn-primary" type="submit">${isEdit ? 'حفظ التعديلات' : 'إضافة الطالب'}</button>
      </form>
    `);

    const grpSel = document.getElementById('stu-group-select');
    grpSel.onchange = () => {
      if (isEdit) return;
      const g = getGroupById(grpSel.value);
      if (g) {
        document.getElementById('stu-billing-select').value = g.billing_type;
        document.getElementById('stu-fee-input').value = g.default_fee;
      }
    };

    document.getElementById('student-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await store.saveStudent({
          id: student?.id,
          name: fd.get('name'),
          phone: fd.get('phone'),
          parent_phone: fd.get('parent_phone'),
          group_id: fd.get('group_id') || null,
          billing_type: fd.get('billing_type'),
          monthly_fee: Number(fd.get('monthly_fee')),
          discount: Number(fd.get('discount') || 0),
          notes: fd.get('notes') || ''
        });
        closeModal();
        toast(isEdit ? 'تم تحديث بيانات الطالب' : 'تم إضافة الطالب بنجاح', 'success');
      } catch (err) {
        toast('فشل الحفظ: ' + err.message, 'error');
      }
    };
  }

  function openStudentDetailModal(studentId) {
    const stu = getStudentById(studentId);
    if (!stu) return;
    const grp = getGroupById(stu.group_id);
    const st = getStudentMonthStatus(stu, ui.month);
    const history = store.state.payments.filter((p) => p.student_id === stu.id);
    const monthAtt = store.state.attendance.filter((a) => a.student_id === stu.id && String(a.attendance_date || '').startsWith(ui.month));
    const attPresent = monthAtt.filter((a) => a.status === 'present').length;
    const attLate = monthAtt.filter((a) => a.status === 'late').length;
    const attAbsent = monthAtt.filter((a) => a.status === 'absent').length;

    openModal(`
      <div class="sheet-header">
        <h3>${esc(stu.name)}</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <div class="card" style="background:var(--surface-2);box-shadow:none;">
        <div class="receipt-row"><span>المجموعة</span><span>${esc(grp ? grp.name : 'بدون مجموعة')}</span></div>
        <div class="receipt-row"><span>نظام الدفع</span><span>${stu.billing_type === 'session' ? 'بالحصة' : 'شهري'} (${formatMoney(stu.monthly_fee)} ج.م)</span></div>
        ${stu.discount > 0 ? `<div class="receipt-row"><span>خصم ثابت</span><span>${formatMoney(stu.discount)} ج.م</span></div>` : ''}
        ${!st.isSession ? `<div class="receipt-row"><span>حالة ${esc(formatMonthLabel(ui.month))}</span><span class="status-badge ${st.status}">${esc(st.label)} (متبقي ${formatMoney(st.remaining)} ج)</span></div>` : ''}
        <div class="receipt-row"><span>حضور ${esc(formatMonthLabel(ui.month))}</span><span>✅ ${attPresent} • ⏰ ${attLate} • ❌ ${attAbsent}</span></div>
        ${stu.parent_phone ? `<div class="receipt-row"><span>ولي الأمر</span><a href="tel:${esc(stu.parent_phone)}" style="color:var(--primary);font-weight:700;text-decoration:none;">${esc(stu.parent_phone)}</a></div>` : ''}
        ${stu.phone ? `<div class="receipt-row"><span>هاتف الطالب</span><a href="tel:${esc(stu.phone)}" style="color:var(--primary);font-weight:700;text-decoration:none;">${esc(stu.phone)}</a></div>` : ''}
        ${stu.notes ? `<div class="receipt-row"><span>ملاحظات</span><span>${esc(stu.notes)}</span></div>` : ''}
      </div>

      <div class="btn-row" style="margin-bottom:12px;">
        <button class="btn btn-primary" type="button" id="detail-pay-btn">💵 تسجيل دفعة</button>
        <button class="btn btn-secondary" type="button" id="detail-edit-btn">تعديل البيانات</button>
      </div>

      <div class="section-head"><h2>سجل الدفعات (${history.length})</h2></div>
      ${history.length ? history.map((p) => `
        <div class="payment-card" style="cursor:pointer;" data-detail-rcpt="${esc(p.id)}">
          <div class="payment-top">
            <div>
              <div style="font-weight:800;font-size:13.5px;">${esc(formatMonthLabel(p.period_month))}${p.session_label ? ' • ' + esc(p.session_label) : ''}</div>
              <div class="staff-sub">${esc(p.recorded_by_name)} • ${esc(formatDateTime(p.paid_at))}</div>
            </div>
            <div class="payment-amount">${formatMoney(p.amount)} ج</div>
          </div>
        </div>
      `).join('') : '<div class="help-text">لا توجد دفعات مسجلة لهذا الطالب بعد.</div>'}

      <div class="btn-stack">
        <button class="btn btn-danger" type="button" id="detail-del-btn">حذف الطالب</button>
      </div>
    `);

    document.getElementById('detail-pay-btn').onclick = () => openPaymentModal({ studentId: stu.id });
    document.getElementById('detail-edit-btn').onclick = () => openStudentModal(stu);
    document.querySelectorAll('[data-detail-rcpt]').forEach((el) => {
      el.onclick = () => openReceiptModal(el.dataset.detailRcpt);
    });
    document.getElementById('detail-del-btn').onclick = () => {
      requirePinIfProtected('حذف طالب', async () => {
        if (!confirm(`هل أنت متأكد من حذف الطالب "${stu.name}" وجميع دفعاته؟`)) return;
        await store.deleteStudent(stu.id);
        closeModal();
        toast('تم حذف الطالب', 'success');
      });
    };
  }

  function openGroupModal(group = null) {
    const isEdit = !!group;
    let color = group?.color || GROUP_COLORS[0];

    openModal(`
      <div class="sheet-header">
        <h3>${isEdit ? 'تعديل المجموعة' : 'مجموعة جديدة'}</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <form id="group-form">
        <div class="form-group">
          <label>اسم المجموعة</label>
          <input name="name" required value="${esc(group?.name || '')}" placeholder="مثال: تالتة ثانوي - فيزياء" />
        </div>
        <div class="form-group">
          <label>الصف / المرحلة (اختياري)</label>
          <input name="stage" value="${esc(group?.stage || '')}" placeholder="مثال: الصف الثالث الثانوي" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>نظام المحاسبة</label>
            <select name="billing_type">
              <option value="monthly" ${group?.billing_type !== 'session' ? 'selected' : ''}>شهري</option>
              <option value="session" ${group?.billing_type === 'session' ? 'selected' : ''}>بالحصة</option>
            </select>
          </div>
          <div class="form-group">
            <label>السعر الافتراضي (ج.م)</label>
            <input type="number" step="0.01" min="0" name="default_fee" required value="${group?.default_fee ?? 200}" />
          </div>
        </div>
        <div class="form-group">
          <label>المواعيد (اختياري)</label>
          <input name="schedule" value="${esc(group?.schedule || '')}" placeholder="مثال: السبت والثلاثاء 5 م" />
        </div>
        <div class="form-group">
          <label>لون المجموعة</label>
          <div class="color-picker-row">
            ${GROUP_COLORS.map((c) => `<button type="button" class="color-swatch ${c === color ? 'active' : ''}" data-color="${c}" style="background:${c};"></button>`).join('')}
          </div>
        </div>
        <button class="btn btn-primary" type="submit">${isEdit ? 'حفظ التعديلات' : 'إضافة المجموعة'}</button>
      </form>
    `);

    document.querySelectorAll('.color-swatch').forEach((sw) => {
      sw.onclick = () => {
        color = sw.dataset.color;
        document.querySelectorAll('.color-swatch').forEach((x) => x.classList.toggle('active', x === sw));
      };
    });

    document.getElementById('group-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await store.saveGroup({
          id: group?.id,
          name: fd.get('name'),
          stage: fd.get('stage'),
          billing_type: fd.get('billing_type'),
          default_fee: Number(fd.get('default_fee')),
          schedule: fd.get('schedule'),
          color
        });
        closeModal();
        toast(isEdit ? 'تم تحديث المجموعة' : 'تم إضافة المجموعة', 'success');
      } catch (err) {
        toast('فشل الحفظ: ' + err.message, 'error');
      }
    };
  }

  function openStaffModal(staff = null) {
    const isEdit = !!staff;
    openModal(`
      <div class="sheet-header">
        <h3>${isEdit ? 'تعديل المستخدم' : 'إضافة مساعد / هاتف جديد'}</h3>
        <button class="close-btn" data-close>×</button>
      </div>
      <form id="staff-form">
        <div class="form-group">
          <label>الاسم</label>
          <input name="name" required value="${esc(staff?.name || '')}" placeholder="مثال: أ. محمد (مساعد)" />
        </div>
        <div class="form-group">
          <label>الصلاحية</label>
          <select name="role">
            <option value="assistant" ${staff?.role !== 'admin' ? 'selected' : ''}>مساعد (يسجل الدفعات ويصدر الإيصالات)</option>
            <option value="admin" ${staff?.role === 'admin' ? 'selected' : ''}>مدير (تحكم كامل وحذف)</option>
          </select>
        </div>
        <div class="form-group">
          <label>رقم سري للمدير (اختياري)</label>
          <input name="pin" type="password" inputmode="numeric" value="${esc(staff?.pin || '')}" placeholder="مثال: 1234" />
          <div class="help-text">إذا أضفت رقماً سرياً للمدير، سيُطلب قبل حذف أي دفعة أو طالب من هاتف المساعد.</div>
        </div>
        <button class="btn btn-primary" type="submit">${isEdit ? 'حفظ' : 'إضافة'}</button>
      </form>
    `);

    document.getElementById('staff-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await store.saveStaff({
          id: staff?.id,
          name: fd.get('name'),
          role: fd.get('role'),
          pin: fd.get('pin') || ''
        });
        closeModal();
        toast(isEdit ? 'تم تحديث المستخدم' : 'تم إضافة المستخدم بنجاح', 'success');
      } catch (err) {
        toast('فشل الحفظ: ' + err.message, 'error');
      }
    };
  }

  // ------------------ MAIN RENDER LOOP ------------------
  function render() {
    renderHeader();
    const content = document.getElementById('app-content');
    if (ui.tab === 'dashboard') {
      content.innerHTML = renderDashboard();
      bindDashboard();
    } else if (ui.tab === 'students') {
      content.innerHTML = renderStudents();
      bindStudents();
    } else if (ui.tab === 'attendance') {
      content.innerHTML = renderAttendance();
      bindAttendance();
    } else if (ui.tab === 'payments') {
      content.innerHTML = renderPayments();
      bindPayments();
    } else {
      content.innerHTML = renderMore();
      bindMore();
    }
  }

  // Global Listeners
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.onclick = () => {
      ui.tab = btn.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
  });

  document.getElementById('active-staff-btn').onclick = openSwitchStaffModal;
  document.getElementById('sync-status-btn').onclick = () => {
    ui.tab = 'more';
    ui.moreSubTab = 'sync';
    render();
  };

  document.getElementById('refresh-btn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('spin');
    const ok = await store.refresh();
    setTimeout(() => btn.classList.remove('spin'), 450);
    toast(ok ? 'تم تحديث البيانات' : 'تعذر التحديث، تحقق من الإنترنت', ok ? 'success' : 'error');
  };

  store.onChange(render);
  store.onRemoteEvent((msg) => toast(`🔔 ${msg}`, 'live', 4200));

  // Boot
  store.init();
})();
