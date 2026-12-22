// =========================================================================
// store.js — طبقة البيانات والمزامنة اللحظية (Supabase Realtime + وضع تجريبي)
// =========================================================================

(function () {
  const STORAGE_KEYS = {
    SETTINGS: 'dafter_settings_v1',
    DATA: 'dafter_demo_data_v1',
    ACTIVE_STAFF: 'dafter_active_staff_v1',
    CENTER_NAME: 'dafter_center_name_v1'
  };

  function getCurrentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function getTodayDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function makeId(prefix = 'id') {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function buildDemoData(workspaceId = 'default') {
    const month = getCurrentMonthKey();
    const now = Date.now();
    const iso = (minsAgo) => new Date(now - minsAgo * 60 * 1000).toISOString();

    const groups = [
      {
        id: 'grp_2sec_ar',
        workspace_id: workspaceId,
        name: 'تانية ثانوي - عربي',
        stage: 'الصف الثاني الثانوي',
        billing_type: 'monthly',
        default_fee: 250,
        schedule: 'السبت والثلاثاء 5 م',
        color: '#0F766E',
        created_at: iso(10000),
        updated_at: iso(10000)
      },
      {
        id: 'grp_3prep_math',
        workspace_id: workspaceId,
        name: 'تالتة إعدادي - رياضيات',
        stage: 'الصف الثالث الإعدادي',
        billing_type: 'monthly',
        default_fee: 200,
        schedule: 'الأحد والأربعاء 4 م',
        color: '#2563EB',
        created_at: iso(9500),
        updated_at: iso(9500)
      },
      {
        id: 'grp_1sec_en',
        workspace_id: workspaceId,
        name: 'أولى ثانوي - إنجليزي',
        stage: 'الصف الأول الثانوي',
        billing_type: 'session',
        default_fee: 60,
        schedule: 'الاثنين والخميس 6 م',
        color: '#7C3AED',
        created_at: iso(9000),
        updated_at: iso(9000)
      }
    ];

    const staff = [
      {
        id: 'stf_admin',
        workspace_id: workspaceId,
        name: 'أ. أحمد (المدير)',
        role: 'admin',
        pin: '',
        active: true,
        created_at: iso(12000),
        updated_at: iso(12000)
      },
      {
        id: 'stf_sara',
        workspace_id: workspaceId,
        name: 'أ. سارة (مساعدة)',
        role: 'assistant',
        pin: '',
        active: true,
        created_at: iso(11500),
        updated_at: iso(11500)
      }
    ];

    const students = [
      { id: 'stu_1', workspace_id: workspaceId, name: 'محمد علي حسن', phone: '01012345601', parent_phone: '01099887701', group_id: 'grp_2sec_ar', billing_type: 'monthly', monthly_fee: 250, discount: 0, notes: '', active: true, created_at: iso(8000), updated_at: iso(8000) },
      { id: 'stu_2', workspace_id: workspaceId, name: 'فاطمة محمود السيد', phone: '01122334402', parent_phone: '01199887702', group_id: 'grp_2sec_ar', billing_type: 'monthly', monthly_fee: 250, discount: 50, notes: 'خصم أخوة', active: true, created_at: iso(7900), updated_at: iso(7900) },
      { id: 'stu_3', workspace_id: workspaceId, name: 'يوسف إبراهيم طارق', phone: '01233445503', parent_phone: '01299887703', group_id: 'grp_2sec_ar', billing_type: 'monthly', monthly_fee: 250, discount: 0, notes: '', active: true, created_at: iso(7800), updated_at: iso(7800) },
      { id: 'stu_4', workspace_id: workspaceId, name: 'ملك خالد عمر', phone: '01044556604', parent_phone: '01099887704', group_id: 'grp_3prep_math', billing_type: 'monthly', monthly_fee: 200, discount: 0, notes: '', active: true, created_at: iso(7700), updated_at: iso(7700) },
      { id: 'stu_5', workspace_id: workspaceId, name: 'عمر سعيد عبد الله', phone: '01555667705', parent_phone: '01599887705', group_id: 'grp_3prep_math', billing_type: 'monthly', monthly_fee: 200, discount: 0, notes: '', active: true, created_at: iso(7600), updated_at: iso(7600) },
      { id: 'stu_6', workspace_id: workspaceId, name: 'جنى وليد كمال', phone: '01166778806', parent_phone: '01199887706', group_id: 'grp_3prep_math', billing_type: 'monthly', monthly_fee: 200, discount: 0, notes: '', active: true, created_at: iso(7500), updated_at: iso(7500) },
      { id: 'stu_7', workspace_id: workspaceId, name: 'كريم هاني فؤاد', phone: '01277889907', parent_phone: '01299887707', group_id: 'grp_1sec_en', billing_type: 'session', monthly_fee: 60, discount: 0, notes: 'دفع بالحصة', active: true, created_at: iso(7400), updated_at: iso(7400) },
      { id: 'stu_8', workspace_id: workspaceId, name: 'سلمى ياسر نبيل', phone: '01088990008', parent_phone: '01099887708', group_id: 'grp_1sec_en', billing_type: 'session', monthly_fee: 60, discount: 0, notes: '', active: true, created_at: iso(7300), updated_at: iso(7300) }
    ];

    const payments = [
      { id: 'pay_1', workspace_id: workspaceId, student_id: 'stu_1', amount: 250, discount: 0, billing_type: 'monthly', period_month: month, session_label: '', method: 'cash', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', notes: '', paid_at: iso(45), created_at: iso(45), updated_at: iso(45) },
      { id: 'pay_2', workspace_id: workspaceId, student_id: 'stu_2', amount: 200, discount: 50, billing_type: 'monthly', period_month: month, session_label: '', method: 'vodafone_cash', recorded_by_id: 'stf_admin', recorded_by_name: 'أ. أحمد (المدير)', notes: 'خصم أخوة 50 ج', paid_at: iso(180), created_at: iso(180), updated_at: iso(180) },
      { id: 'pay_3', workspace_id: workspaceId, student_id: 'stu_4', amount: 100, discount: 0, billing_type: 'monthly', period_month: month, session_label: '', method: 'instapay', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', notes: 'دفعة أولى والباقي الأسبوع القادم', paid_at: iso(320), created_at: iso(320), updated_at: iso(320) },
      { id: 'pay_4', workspace_id: workspaceId, student_id: 'stu_5', amount: 200, discount: 0, billing_type: 'monthly', period_month: month, session_label: '', method: 'cash', recorded_by_id: 'stf_admin', recorded_by_name: 'أ. أحمد (المدير)', notes: '', paid_at: iso(1500), created_at: iso(1500), updated_at: iso(1500) },
      { id: 'pay_5', workspace_id: workspaceId, student_id: 'stu_7', amount: 60, discount: 0, billing_type: 'session', period_month: month, session_label: 'حصة 1', method: 'cash', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', notes: '', paid_at: iso(2900), created_at: iso(2900), updated_at: iso(2900) }
    ];

    const todayKey = getTodayDateKey();
    const attendance = [
      { id: 'att_1', workspace_id: workspaceId, student_id: 'stu_1', group_id: 'grp_2sec_ar', attendance_date: todayKey, status: 'present', notes: '', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', created_at: iso(40), updated_at: iso(40) },
      { id: 'att_2', workspace_id: workspaceId, student_id: 'stu_2', group_id: 'grp_2sec_ar', attendance_date: todayKey, status: 'present', notes: '', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', created_at: iso(39), updated_at: iso(39) },
      { id: 'att_3', workspace_id: workspaceId, student_id: 'stu_3', group_id: 'grp_2sec_ar', attendance_date: todayKey, status: 'absent', notes: '', recorded_by_id: 'stf_sara', recorded_by_name: 'أ. سارة (مساعدة)', created_at: iso(38), updated_at: iso(38) }
    ];

    return { groups, staff_members: staff, students, payments, attendance };
  }

  class DataStore {
    constructor() {
      this.mode = 'demo'; // 'demo' | 'supabase'
      this.syncStatus = 'demo'; // 'demo' | 'connecting' | 'live' | 'offline' | 'error'
      this.lastError = '';
      this.client = null;
      this.channel = null;
      this.broadcast = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dafter_masroofat_sync') : null;
      this.listeners = new Set();
      this.remoteToastListeners = new Set();
      this.state = {
        groups: [],
        staff_members: [],
        students: [],
        payments: [],
        attendance: []
      };
      this.settings = this.loadSettings();
      this.activeStaffId = localStorage.getItem(STORAGE_KEYS.ACTIVE_STAFF) || '';
      this.centerName = localStorage.getItem(STORAGE_KEYS.CENTER_NAME) || 'دفتر المصروفات';

      if (this.broadcast) {
        this.broadcast.onmessage = (ev) => {
          if (this.mode !== 'demo') return;
          if (ev.data && ev.data.type === 'DATA_UPDATED') {
            this.loadDemoFromStorage();
            this.emit();
            if (ev.data.message) this.emitRemoteToast(ev.data.message);
          }
        };
      }

      window.addEventListener('online', () => {
        if (this.mode === 'supabase') this.connectSupabase();
      });
      window.addEventListener('offline', () => {
        if (this.mode === 'supabase') {
          this.syncStatus = 'offline';
          this.emit();
        }
      });
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    onRemoteEvent(fn) {
      this.remoteToastListeners.add(fn);
      return () => this.remoteToastListeners.delete(fn);
    }

    emit() {
      this.listeners.forEach((fn) => fn(this));
    }

    emitRemoteToast(msg) {
      this.remoteToastListeners.forEach((fn) => fn(msg));
    }

    readSetupHash() {
      try {
        const hash = window.location.hash || '';
        if (!hash.startsWith('#setup=')) return null;
        const raw = decodeURIComponent(hash.slice('#setup='.length));
        const decoded = JSON.parse(decodeURIComponent(escape(atob(raw))));
        if (decoded && decoded.supabaseUrl && decoded.supabaseAnonKey) {
          return {
            supabaseUrl: String(decoded.supabaseUrl).trim(),
            supabaseAnonKey: String(decoded.supabaseAnonKey).trim(),
            workspaceId: String(decoded.workspaceId || 'default').trim() || 'default',
            centerName: decoded.centerName ? String(decoded.centerName).trim() : ''
          };
        }
      } catch (e) {
        console.warn('Invalid setup hash:', e);
      }
      return null;
    }

    loadSettings() {
      const fromHash = this.readSetupHash();
      if (fromHash) {
        const saved = {
          supabaseUrl: fromHash.supabaseUrl,
          supabaseAnonKey: fromHash.supabaseAnonKey,
          workspaceId: fromHash.workspaceId
        };
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(saved));
        if (fromHash.centerName) {
          localStorage.setItem(STORAGE_KEYS.CENTER_NAME, fromHash.centerName);
          this.centerName = fromHash.centerName;
        }
        // Clear hash gently so reloading doesn't re-import old config
        if (history && history.replaceState) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        return saved;
      }

      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || 'null');
        if (stored && stored.supabaseUrl && stored.supabaseAnonKey) {
          return {
            supabaseUrl: String(stored.supabaseUrl).trim(),
            supabaseAnonKey: String(stored.supabaseAnonKey).trim(),
            workspaceId: String(stored.workspaceId || 'default').trim() || 'default'
          };
        }
      } catch {}

      const cfg = window.APP_CONFIG || {};
      return {
        supabaseUrl: String(cfg.supabaseUrl || '').trim(),
        supabaseAnonKey: String(cfg.supabaseAnonKey || '').trim(),
        workspaceId: String(cfg.workspaceId || 'default').trim() || 'default'
      };
    }

    saveSettings({ supabaseUrl, supabaseAnonKey, workspaceId }) {
      this.settings = {
        supabaseUrl: String(supabaseUrl || '').trim().replace(/\/+$/, ''),
        supabaseAnonKey: String(supabaseAnonKey || '').trim(),
        workspaceId: String(workspaceId || 'default').trim() || 'default'
      };
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
    }

    clearSupabaseSettings() {
      this.disconnectChannel();
      this.client = null;
      this.settings = { supabaseUrl: '', supabaseAnonKey: '', workspaceId: 'default' };
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      this.mode = 'demo';
      this.syncStatus = 'demo';
      this.lastError = '';
      this.loadDemoFromStorage();
      this.ensureActiveStaff();
      this.emit();
    }

    setCenterName(name) {
      this.centerName = String(name || 'دفتر المصروفات').trim() || 'دفتر المصروفات';
      localStorage.setItem(STORAGE_KEYS.CENTER_NAME, this.centerName);
      this.emit();
    }

    setActiveStaff(id) {
      this.activeStaffId = id || '';
      localStorage.setItem(STORAGE_KEYS.ACTIVE_STAFF, this.activeStaffId);
      this.emit();
    }

    getActiveStaff() {
      return this.state.staff_members.find((s) => s.id === this.activeStaffId) || this.state.staff_members[0] || null;
    }

    ensureActiveStaff() {
      if (!this.state.staff_members.length) return;
      const exists = this.state.staff_members.some((s) => s.id === this.activeStaffId);
      if (!exists) {
        this.activeStaffId = this.state.staff_members[0].id;
        localStorage.setItem(STORAGE_KEYS.ACTIVE_STAFF, this.activeStaffId);
      }
    }

    loadDemoFromStorage() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.DATA);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.students)) {
            this.state = {
              groups: parsed.groups || [],
              staff_members: parsed.staff_members || [],
              students: parsed.students || [],
              payments: parsed.payments || [],
              attendance: parsed.attendance || []
            };
            return;
          }
        }
      } catch {}
      this.state = buildDemoData(this.settings.workspaceId);
      this.saveDemoToStorage();
    }

    saveDemoToStorage(broadcastMsg = '') {
      localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(this.state));
      if (this.broadcast && broadcastMsg !== null) {
        this.broadcast.postMessage({ type: 'DATA_UPDATED', message: broadcastMsg });
      }
    }

    async init() {
      if (this.settings.supabaseUrl && this.settings.supabaseAnonKey) {
        await this.connectSupabase();
      } else {
        this.mode = 'demo';
        this.syncStatus = 'demo';
        this.loadDemoFromStorage();
        this.ensureActiveStaff();
        this.emit();
      }
    }

    disconnectChannel() {
      if (this.channel && this.client) {
        try {
          this.client.removeChannel(this.channel);
        } catch {}
        this.channel = null;
      }
    }

    async connectSupabase() {
      this.lastError = '';
      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        this.mode = 'demo';
        this.syncStatus = 'error';
        this.lastError = 'تعذر تحميل مكتبة Supabase. تأكد من الاتصال بالإنترنت وأعد المحاولة.';
        this.loadDemoFromStorage();
        this.ensureActiveStaff();
        this.emit();
        return false;
      }

      if (!this.settings.supabaseUrl || !this.settings.supabaseAnonKey) {
        this.mode = 'demo';
        this.syncStatus = 'demo';
        this.loadDemoFromStorage();
        this.ensureActiveStaff();
        this.emit();
        return false;
      }

      this.syncStatus = 'connecting';
      this.emit();

      try {
        this.disconnectChannel();
        this.client = window.supabase.createClient(this.settings.supabaseUrl, this.settings.supabaseAnonKey, {
          auth: { persistSession: false },
          realtime: { params: { eventsPerSecond: 10 } }
        });

        await this.fetchAllFromSupabase();
        this.mode = 'supabase';
        this.subscribeRealtime();
        this.syncStatus = 'live';
        this.ensureActiveStaff();
        this.emit();
        return true;
      } catch (err) {
        console.error('Supabase connection failed:', err);
        this.mode = 'demo';
        this.syncStatus = 'error';
        this.lastError = err && err.message ? err.message : 'فشل الاتصال بقاعدة البيانات';
        this.loadDemoFromStorage();
        this.ensureActiveStaff();
        this.emit();
        return false;
      }
    }

    async fetchAllFromSupabase() {
      const ws = this.settings.workspaceId || 'default';
      const [gRes, sfRes, stRes, pRes, aRes] = await Promise.all([
        this.client.from('groups').select('*').eq('workspace_id', ws).order('created_at', { ascending: true }),
        this.client.from('staff_members').select('*').eq('workspace_id', ws).order('created_at', { ascending: true }),
        this.client.from('students').select('*').eq('workspace_id', ws).order('created_at', { ascending: true }),
        this.client.from('payments').select('*').eq('workspace_id', ws).order('paid_at', { ascending: false }),
        this.client.from('attendance').select('*').eq('workspace_id', ws).order('attendance_date', { ascending: false })
      ]);

      const firstErr = gRes.error || sfRes.error || stRes.error || pRes.error;
      if (firstErr) throw firstErr;

      // Gracefully tolerate older databases that haven't added the attendance table yet
      if (aRes.error) {
        console.warn('Attendance table not ready:', aRes.error.message);
      }

      this.state = {
        groups: (gRes.data || []).map(this.normalizeGroup),
        staff_members: sfRes.data || [],
        students: (stRes.data || []).map(this.normalizeStudent),
        payments: (pRes.data || []).map(this.normalizePayment),
        attendance: aRes.error ? [] : (aRes.data || [])
      };

      // Guarantee at least one admin profile exists so phones can record payments immediately
      if (this.state.staff_members.length === 0) {
        const defaultAdmin = {
          id: makeId('stf'),
          workspace_id: ws,
          name: 'المدير',
          role: 'admin',
          pin: '',
          active: true
        };
        const { data } = await this.client.from('staff_members').insert(defaultAdmin).select().single();
        if (data) this.state.staff_members = [data];
      }
    }

    normalizeGroup(g) {
      return { ...g, default_fee: Number(g.default_fee || 0) };
    }

    normalizeStudent(s) {
      return { ...s, monthly_fee: Number(s.monthly_fee || 0), discount: Number(s.discount || 0) };
    }

    normalizePayment(p) {
      return { ...p, amount: Number(p.amount || 0), discount: Number(p.discount || 0) };
    }

    subscribeRealtime() {
      if (!this.client) return;
      const ws = this.settings.workspaceId || 'default';
      this.disconnectChannel();

      const handleChange = (table, payload) => {
        const { eventType, new: newRow, old: oldRow } = payload;
        if (newRow && newRow.workspace_id && newRow.workspace_id !== ws) return;

        let list = [...(this.state[table] || [])];
        if (eventType === 'INSERT' && newRow) {
          const item = table === 'payments' ? this.normalizePayment(newRow)
            : table === 'students' ? this.normalizeStudent(newRow)
            : table === 'groups' ? this.normalizeGroup(newRow) : newRow;
          const exists = list.some((x) => x.id === item.id);
          if (!exists) {
            if (table === 'payments') list.unshift(item);
            else list.push(item);
            if (table === 'payments') {
              const stu = this.state.students.find((s) => s.id === item.student_id);
              const stuName = stu ? stu.name : 'طالب';
              this.emitRemoteToast(`تحديث لحظي: ${item.recorded_by_name} سجّل ${item.amount} ج.م للطالب ${stuName}`);
            } else if (table === 'students') {
              this.emitRemoteToast(`تحديث لحظي: تم إضافة الطالب ${item.name}`);
            }
          }
        } else if (eventType === 'UPDATE' && newRow) {
          const item = table === 'payments' ? this.normalizePayment(newRow)
            : table === 'students' ? this.normalizeStudent(newRow)
            : table === 'groups' ? this.normalizeGroup(newRow) : newRow;
          const idx = list.findIndex((x) => x.id === item.id);
          if (idx >= 0) list[idx] = item;
          else list.push(item);
        } else if (eventType === 'DELETE' && oldRow) {
          list = list.filter((x) => x.id !== oldRow.id);
        }

        if (table === 'payments') {
          list.sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
        }
        this.state[table] = list;
        this.ensureActiveStaff();
        this.emit();
      };

      this.channel = this.client
        .channel(`dafter_realtime_${ws}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'groups', filter: `workspace_id=eq.${ws}` }, (p) => handleChange('groups', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_members', filter: `workspace_id=eq.${ws}` }, (p) => handleChange('staff_members', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'students', filter: `workspace_id=eq.${ws}` }, (p) => handleChange('students', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `workspace_id=eq.${ws}` }, (p) => handleChange('payments', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `workspace_id=eq.${ws}` }, (p) => handleChange('attendance', p))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            this.syncStatus = 'live';
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            this.syncStatus = 'error';
            this.lastError = 'انقطع الاتصال اللحظي، سيتم إعادة المحاولة.';
          } else if (status === 'CLOSED') {
            this.syncStatus = 'offline';
          }
          this.emit();
        });
    }

    async refresh() {
      if (this.mode === 'supabase') {
        try {
          await this.fetchAllFromSupabase();
          this.syncStatus = 'live';
          this.emit();
          return true;
        } catch (err) {
          this.syncStatus = 'error';
          this.lastError = err.message || 'فشل تحديث البيانات';
          this.emit();
          return false;
        }
      } else {
        this.loadDemoFromStorage();
        this.emit();
        return true;
      }
    }

    // ------------------ CRUD: GROUPS ------------------
    async saveGroup(payload) {
      const ws = this.settings.workspaceId || 'default';
      const now = new Date().toISOString();
      const record = {
        id: payload.id || makeId('grp'),
        workspace_id: ws,
        name: String(payload.name || '').trim(),
        stage: String(payload.stage || '').trim(),
        billing_type: payload.billing_type === 'session' ? 'session' : 'monthly',
        default_fee: Number(payload.default_fee || 0),
        schedule: String(payload.schedule || '').trim(),
        color: payload.color || '#0F766E',
        updated_at: now
      };
      if (!payload.id) record.created_at = now;

      if (this.mode === 'supabase') {
        const { data, error } = await this.client.from('groups').upsert(record).select().single();
        if (error) throw error;
        const norm = this.normalizeGroup(data);
        const idx = this.state.groups.findIndex((g) => g.id === norm.id);
        if (idx >= 0) this.state.groups[idx] = norm;
        else this.state.groups.push(norm);
        this.emit();
        return norm;
      } else {
        const idx = this.state.groups.findIndex((g) => g.id === record.id);
        if (idx >= 0) this.state.groups[idx] = { ...this.state.groups[idx], ...record };
        else this.state.groups.push(record);
        this.saveDemoToStorage(`تم تحديث المجموعة: ${record.name}`);
        this.emit();
        return record;
      }
    }

    async deleteGroup(id) {
      if (this.mode === 'supabase') {
        const { error } = await this.client.from('groups').delete().eq('id', id);
        if (error) throw error;
      }
      this.state.groups = this.state.groups.filter((g) => g.id !== id);
      this.state.students = this.state.students.map((s) => (s.group_id === id ? { ...s, group_id: null } : s));
      if (this.mode === 'demo') this.saveDemoToStorage('تم حذف مجموعة');
      this.emit();
    }

    // ------------------ CRUD: STAFF ------------------
    async saveStaff(payload) {
      const ws = this.settings.workspaceId || 'default';
      const now = new Date().toISOString();
      const record = {
        id: payload.id || makeId('stf'),
        workspace_id: ws,
        name: String(payload.name || '').trim(),
        role: payload.role === 'admin' ? 'admin' : 'assistant',
        pin: String(payload.pin || '').trim(),
        active: payload.active !== false,
        updated_at: now
      };
      if (!payload.id) record.created_at = now;

      if (this.mode === 'supabase') {
        const { data, error } = await this.client.from('staff_members').upsert(record).select().single();
        if (error) throw error;
        const idx = this.state.staff_members.findIndex((s) => s.id === data.id);
        if (idx >= 0) this.state.staff_members[idx] = data;
        else this.state.staff_members.push(data);
        this.emit();
        return data;
      } else {
        const idx = this.state.staff_members.findIndex((s) => s.id === record.id);
        if (idx >= 0) this.state.staff_members[idx] = { ...this.state.staff_members[idx], ...record };
        else this.state.staff_members.push(record);
        this.saveDemoToStorage(`تم حفظ المستخدم: ${record.name}`);
        this.emit();
        return record;
      }
    }

    async deleteStaff(id) {
      if (this.state.staff_members.length <= 1) throw new Error('يجب الإبقاء على مستخدم واحد على الأقل.');
      if (this.mode === 'supabase') {
        const { error } = await this.client.from('staff_members').delete().eq('id', id);
        if (error) throw error;
      }
      this.state.staff_members = this.state.staff_members.filter((s) => s.id !== id);
      this.ensureActiveStaff();
      if (this.mode === 'demo') this.saveDemoToStorage('تم حذف مستخدم');
      this.emit();
    }

    // ------------------ CRUD: STUDENTS ------------------
    async saveStudent(payload) {
      const ws = this.settings.workspaceId || 'default';
      const now = new Date().toISOString();
      const record = {
        id: payload.id || makeId('stu'),
        workspace_id: ws,
        name: String(payload.name || '').trim(),
        phone: String(payload.phone || '').trim(),
        parent_phone: String(payload.parent_phone || '').trim(),
        group_id: payload.group_id || null,
        billing_type: payload.billing_type === 'session' ? 'session' : 'monthly',
        monthly_fee: Number(payload.monthly_fee || 0),
        discount: Number(payload.discount || 0),
        notes: String(payload.notes || '').trim(),
        active: payload.active !== false,
        updated_at: now
      };
      if (!payload.id) record.created_at = now;

      if (this.mode === 'supabase') {
        const { data, error } = await this.client.from('students').upsert(record).select().single();
        if (error) throw error;
        const norm = this.normalizeStudent(data);
        const idx = this.state.students.findIndex((s) => s.id === norm.id);
        if (idx >= 0) this.state.students[idx] = norm;
        else this.state.students.push(norm);
        this.emit();
        return norm;
      } else {
        const idx = this.state.students.findIndex((s) => s.id === record.id);
        if (idx >= 0) this.state.students[idx] = { ...this.state.students[idx], ...record };
        else this.state.students.push(record);
        this.saveDemoToStorage(idx >= 0 ? `تم تعديل بيانات: ${record.name}` : `تم إضافة طالب جديد: ${record.name}`);
        this.emit();
        return record;
      }
    }

    async deleteStudent(id) {
      if (this.mode === 'supabase') {
        const { error } = await this.client.from('students').delete().eq('id', id);
        if (error) throw error;
      }
      this.state.students = this.state.students.filter((s) => s.id !== id);
      this.state.payments = this.state.payments.filter((p) => p.student_id !== id);
      this.state.attendance = this.state.attendance.filter((a) => a.student_id !== id);
      if (this.mode === 'demo') this.saveDemoToStorage('تم حذف طالب');
      this.emit();
    }

    // ------------------ CRUD: ATTENDANCE ------------------
    async setAttendance({ student_id, group_id = null, attendance_date, status, notes = '' }) {
      const ws = this.settings.workspaceId || 'default';
      const dateKey = attendance_date || getTodayDateKey();
      const now = new Date().toISOString();
      const activeStaff = this.getActiveStaff();
      const existing = this.state.attendance.find(
        (a) => a.student_id === student_id && a.attendance_date === dateKey
      );

      // Tapping the already-selected status clears the record
      if (existing && existing.status === status && notes === '') {
        if (this.mode === 'supabase') {
          const { error } = await this.client.from('attendance').delete().eq('id', existing.id);
          if (error) throw error;
        }
        this.state.attendance = this.state.attendance.filter((a) => a.id !== existing.id);
        if (this.mode === 'demo') this.saveDemoToStorage('تم تحديث الحضور');
        this.emit();
        return null;
      }

      const record = {
        id: existing ? existing.id : makeId('att'),
        workspace_id: ws,
        student_id,
        group_id: group_id || null,
        attendance_date: dateKey,
        status,
        notes: String(notes || (existing ? existing.notes : '')).trim(),
        recorded_by_id: activeStaff ? activeStaff.id : null,
        recorded_by_name: activeStaff ? activeStaff.name : 'غير محدد',
        updated_at: now
      };
      if (!existing) record.created_at = now;

      if (this.mode === 'supabase') {
        const { data, error } = await this.client
          .from('attendance')
          .upsert(record, { onConflict: 'workspace_id,student_id,attendance_date' })
          .select()
          .single();
        if (error) throw error;
        const idx = this.state.attendance.findIndex((a) => a.id === data.id || (a.student_id === data.student_id && a.attendance_date === data.attendance_date));
        if (idx >= 0) this.state.attendance[idx] = data;
        else this.state.attendance.unshift(data);
        this.emit();
        return data;
      } else {
        const idx = this.state.attendance.findIndex((a) => a.student_id === student_id && a.attendance_date === dateKey);
        if (idx >= 0) this.state.attendance[idx] = { ...this.state.attendance[idx], ...record };
        else this.state.attendance.unshift(record);
        const stu = this.state.students.find((s) => s.id === student_id);
        const stLabel = status === 'present' ? 'حاضر' : (status === 'absent' ? 'غائب' : 'متأخر');
        this.saveDemoToStorage(`${record.recorded_by_name} سجّل ${stu ? stu.name : 'طالب'}: ${stLabel}`);
        this.emit();
        return record;
      }
    }

    async bulkMarkPresent(studentsList, attendance_date) {
      const ws = this.settings.workspaceId || 'default';
      const dateKey = attendance_date || getTodayDateKey();
      const now = new Date().toISOString();
      const activeStaff = this.getActiveStaff();
      if (!studentsList.length) return;

      const records = studentsList.map((stu) => {
        const existing = this.state.attendance.find(
          (a) => a.student_id === stu.id && a.attendance_date === dateKey
        );
        return {
          id: existing ? existing.id : makeId('att'),
          workspace_id: ws,
          student_id: stu.id,
          group_id: stu.group_id || null,
          attendance_date: dateKey,
          status: 'present',
          notes: existing ? existing.notes : '',
          recorded_by_id: activeStaff ? activeStaff.id : null,
          recorded_by_name: activeStaff ? activeStaff.name : 'غير محدد',
          created_at: existing ? existing.created_at : now,
          updated_at: now
        };
      });

      if (this.mode === 'supabase') {
        const { data, error } = await this.client
          .from('attendance')
          .upsert(records, { onConflict: 'workspace_id,student_id,attendance_date' })
          .select();
        if (error) throw error;
        for (const row of (data || [])) {
          const idx = this.state.attendance.findIndex((a) => a.student_id === row.student_id && a.attendance_date === row.attendance_date);
          if (idx >= 0) this.state.attendance[idx] = row;
          else this.state.attendance.unshift(row);
        }
        this.emit();
      } else {
        for (const row of records) {
          const idx = this.state.attendance.findIndex((a) => a.student_id === row.student_id && a.attendance_date === row.attendance_date);
          if (idx >= 0) this.state.attendance[idx] = row;
          else this.state.attendance.unshift(row);
        }
        this.saveDemoToStorage(`تم تحضير ${records.length} طالب`);
        this.emit();
      }
    }

    // ------------------ CRUD: PAYMENTS ------------------
    async savePayment(payload) {
      const ws = this.settings.workspaceId || 'default';
      const now = new Date().toISOString();
      const activeStaff = this.getActiveStaff();
      const record = {
        id: payload.id || makeId('pay'),
        workspace_id: ws,
        student_id: payload.student_id,
        amount: Number(payload.amount || 0),
        discount: Number(payload.discount || 0),
        billing_type: payload.billing_type === 'session' ? 'session' : 'monthly',
        period_month: payload.period_month || getCurrentMonthKey(),
        session_label: String(payload.session_label || '').trim(),
        method: payload.method || 'cash',
        recorded_by_id: payload.recorded_by_id || (activeStaff ? activeStaff.id : null),
        recorded_by_name: payload.recorded_by_name || (activeStaff ? activeStaff.name : 'غير محدد'),
        notes: String(payload.notes || '').trim(),
        paid_at: payload.paid_at || now,
        updated_at: now
      };
      if (!payload.id) record.created_at = now;

      if (this.mode === 'supabase') {
        const { data, error } = await this.client.from('payments').upsert(record).select().single();
        if (error) throw error;
        const norm = this.normalizePayment(data);
        const idx = this.state.payments.findIndex((p) => p.id === norm.id);
        if (idx >= 0) this.state.payments[idx] = norm;
        else this.state.payments.unshift(norm);
        this.state.payments.sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
        this.emit();
        return norm;
      } else {
        const stu = this.state.students.find((s) => s.id === record.student_id);
        const idx = this.state.payments.findIndex((p) => p.id === record.id);
        if (idx >= 0) this.state.payments[idx] = { ...this.state.payments[idx], ...record };
        else this.state.payments.unshift(record);
        this.state.payments.sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
        this.saveDemoToStorage(`${record.recorded_by_name} سجّل ${record.amount} ج.م للطالب ${stu ? stu.name : ''}`);
        this.emit();
        return record;
      }
    }

    async deletePayment(id) {
      if (this.mode === 'supabase') {
        const { error } = await this.client.from('payments').delete().eq('id', id);
        if (error) throw error;
      }
      this.state.payments = this.state.payments.filter((p) => p.id !== id);
      if (this.mode === 'demo') this.saveDemoToStorage('تم حذف دفعة');
      this.emit();
    }

    // ------------------ BACKUP / SEED ------------------
    async seedDemoToSupabase() {
      if (this.mode !== 'supabase' || !this.client) throw new Error('يجب الاتصال بـ Supabase أولاً.');
      const demo = buildDemoData(this.settings.workspaceId || 'default');
      const gErr = (await this.client.from('groups').upsert(demo.groups)).error;
      if (gErr) throw gErr;
      const sfErr = (await this.client.from('staff_members').upsert(demo.staff_members)).error;
      if (sfErr) throw sfErr;
      const stErr = (await this.client.from('students').upsert(demo.students)).error;
      if (stErr) throw stErr;
      const pErr = (await this.client.from('payments').upsert(demo.payments)).error;
      if (pErr) throw pErr;
      if (demo.attendance?.length) {
        const aErr = (await this.client.from('attendance').upsert(demo.attendance, { onConflict: 'workspace_id,student_id,attendance_date' })).error;
        if (aErr) console.warn('Attendance seed skipped:', aErr.message);
      }
      await this.fetchAllFromSupabase();
      this.ensureActiveStaff();
      this.emit();
    }

    exportBackupJSON() {
      return JSON.stringify({
        exported_at: new Date().toISOString(),
        center_name: this.centerName,
        workspace_id: this.settings.workspaceId,
        data: this.state
      }, null, 2);
    }

    async importBackupJSON(jsonText) {
      const parsed = JSON.parse(jsonText);
      const data = parsed.data || parsed;
      if (!Array.isArray(data.students) || !Array.isArray(data.payments)) {
        throw new Error('ملف النسخة الاحتياطية غير صالح.');
      }
      const ws = this.settings.workspaceId || 'default';
      if (this.mode === 'supabase' && this.client) {
        if (data.groups?.length) {
          const { error } = await this.client.from('groups').upsert(data.groups.map((x) => ({ ...x, workspace_id: ws })));
          if (error) throw error;
        }
        if (data.staff_members?.length) {
          const { error } = await this.client.from('staff_members').upsert(data.staff_members.map((x) => ({ ...x, workspace_id: ws })));
          if (error) throw error;
        }
        if (data.students?.length) {
          const { error } = await this.client.from('students').upsert(data.students.map((x) => ({ ...x, workspace_id: ws })));
          if (error) throw error;
        }
        if (data.payments?.length) {
          const { error } = await this.client.from('payments').upsert(data.payments.map((x) => ({ ...x, workspace_id: ws })));
          if (error) throw error;
        }
        if (data.attendance?.length) {
          const { error } = await this.client.from('attendance').upsert(data.attendance.map((x) => ({ ...x, workspace_id: ws })), { onConflict: 'workspace_id,student_id,attendance_date' });
          if (error) console.warn('Attendance import skipped:', error.message);
        }
        await this.fetchAllFromSupabase();
      } else {
        this.state = {
          groups: data.groups || [],
          staff_members: data.staff_members || [],
          students: data.students || [],
          payments: data.payments || [],
          attendance: data.attendance || []
        };
        this.saveDemoToStorage('تم استيراد النسخة الاحتياطية');
      }
      this.ensureActiveStaff();
      this.emit();
    }

    buildShareSetupLink() {
      if (!this.settings.supabaseUrl || !this.settings.supabaseAnonKey) return '';
      const payload = {
        supabaseUrl: this.settings.supabaseUrl,
        supabaseAnonKey: this.settings.supabaseAnonKey,
        workspaceId: this.settings.workspaceId || 'default',
        centerName: this.centerName
      };
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      return `${window.location.origin}${window.location.pathname}#setup=${encodeURIComponent(encoded)}`;
    }
  }

  window.getCurrentMonthKey = getCurrentMonthKey;
  window.getTodayDateKey = getTodayDateKey;
  window.store = new DataStore();
})();
