-- ============================================================================
-- دفتر المصروفات — قاعدة بيانات Supabase (مزامنة لحظية بين عدة هواتف)
-- ============================================================================
-- طريقة الاستخدام:
-- 1) افتح مشروعك في Supabase -> SQL Editor -> New Query
-- 2) الصق هذا الكود بالكامل واضغط Run
-- 3) من Project Settings -> API انسخ Project URL و anon key إلى شاشة الإعدادات في التطبيق

create extension if not exists "pgcrypto";

-- 1) جدول المجموعات / الصفوف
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

-- 2) جدول الموظفين / المساعدين (كل هاتف يسجل باسم أحدهم)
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

-- 3) جدول الطلبة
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

-- 4) جدول المصروفات / الدفعات
create table if not exists public.payments (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  student_id text not null references public.students(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  billing_type text not null default 'monthly' check (billing_type in ('monthly', 'session')),
  period_month text not null, -- مثال: '2026-12'
  session_label text default '', -- مثال: 'حصة 3' أو '2026-12-15'
  method text not null default 'cash' check (method in ('cash', 'vodafone_cash', 'instapay', 'bank')),
  recorded_by_id text references public.staff_members(id) on delete set null,
  recorded_by_name text not null default 'غير محدد',
  notes text default '',
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5) جدول الحضور والغياب
create table if not exists public.attendance (
  id text primary key default gen_random_uuid()::text,
  workspace_id text not null default 'default',
  student_id text not null references public.students(id) on delete cascade,
  group_id text references public.groups(id) on delete set null,
  attendance_date text not null, -- مثال: '2026-12-21'
  status text not null check (status in ('present', 'absent', 'late')),
  notes text default '',
  recorded_by_id text references public.staff_members(id) on delete set null,
  recorded_by_name text not null default 'غير محدد',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, student_id, attendance_date)
);

-- فهارس لتسريع البحث والتقارير
create index if not exists idx_groups_ws on public.groups(workspace_id);
create index if not exists idx_staff_ws on public.staff_members(workspace_id);
create index if not exists idx_students_ws on public.students(workspace_id);
create index if not exists idx_students_group on public.students(group_id);
create index if not exists idx_payments_ws_month on public.payments(workspace_id, period_month);
create index if not exists idx_payments_student on public.payments(student_id);
create index if not exists idx_payments_paid_at on public.payments(paid_at desc);
create index if not exists idx_attendance_ws_date on public.attendance(workspace_id, attendance_date);
create index if not exists idx_attendance_student on public.attendance(student_id);

-- تحديث عمود updated_at تلقائياً
create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_groups_updated_at on public.groups;
create trigger trg_groups_updated_at before update on public.groups
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_staff_updated_at on public.staff_members;
create trigger trg_staff_updated_at before update on public.staff_members
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at before update on public.students
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at before update on public.payments
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at before update on public.attendance
  for each row execute function public.handle_updated_at();

-- تفعيل المزامنة اللحظية (Realtime) لجميع الجداول — بما في ذلك الحذف بين الهواتف
alter table public.groups replica identity full;
alter table public.staff_members replica identity full;
alter table public.students replica identity full;
alter table public.payments replica identity full;
alter table public.attendance replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.groups;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.staff_members;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.students;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.payments;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.attendance;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- صلاحيات الوصول (Row Level Security - RLS)
-- ============================================================================
-- ملاحظة أمنية مهمة:
-- السياسات التالية مصممة للبدء السريع بين عدة هواتف باستخدام كود السنتر (workspace_id)
-- ومفتاح anon العام. قبل نشر التطبيق على نطاق واسع أو للعامة، يُنصح بتفعيل
-- Supabase Authentication (تسجيل الدخول بالبريد/كلمة المرور) واستبدال
-- شرط `using (true)` بشرط يعتمد على `auth.uid()` أو جدول عضوية المستخدمين.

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

-- منح صلاحيات القراءة والكتابة لدور anon و authenticated (مطلوب في مشاريع Supabase الجديدة)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.groups to anon, authenticated;
grant select, insert, update, delete on table public.staff_members to anon, authenticated;
grant select, insert, update, delete on table public.students to anon, authenticated;
grant select, insert, update, delete on table public.payments to anon, authenticated;
grant select, insert, update, delete on table public.attendance to anon, authenticated;
