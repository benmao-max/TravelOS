// 資料層：畫面只認得 Repo 介面，背後可以是雲端(Supabase)或單機(AsyncStorage)。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dayDiff, isDate, isLocal, todayStr } from '@core/dates.ts';
import { MAX_DAYS } from '@core/types.ts';
import { cleanBase, cleanStops } from '@core/route.ts';
import { cleanAsks, cleanMemo } from '@core/memory.ts';
import type { Base, Booking, Bundle, DayNote, Expense, Item, Message, Plan, Role, Sync, Template, Trip } from '@core/types.ts';
import type { Offer, PriceRef } from './agencyMatch';
import { demoOffers, demoRefs } from '../data/demo';
import { ownKey } from './own.ts';
import { supabase } from './supabase';

export type Profile = { display_name: string; notify: boolean; /** 住的城市:旅程的起點與終點。沒設定就用時區猜 */ home?: Base | null; /** AI 排每一趟旅程都要照做的習慣 */ asks?: string[] };
export type NewTrip = Omit<Trip, 'id' | 'created_at'>;
/** 可以整批更新的欄位 */
export type ItemPatch = Partial<Pick<Item, 'sort_order' | 'day_no' | 'start_time' | 'done' | 'title' | 'data'>>;
export type New<T> = Omit<T, 'id'> & { id?: string };

/** 加入前看到的內容 */
export type Peek = { trip_id: string | null; title: string; destination: string; depart_date: string | null; return_date: string | null; owner: string | null; role: Role; orders: boolean; people: number };
/** 多人共編。單機模式沒有,是 null */
export interface Team {
  invite(trip: string, role: 'editor' | 'viewer', fresh?: boolean): Promise<{ code: string; expires_at: string }>;
  stop(trip: string): Promise<void>;
  peek(code: string): Promise<Peek>;
  join(code: string): Promise<string>;
  /** 回報正在看哪一天,拿回版本、成員與最近的變更;已經不在這趟旅程就是 null */
  sync(trip: string, day: number | null): Promise<Sync | null>;
  setRole(trip: string, user: string, role: 'editor' | 'viewer'): Promise<void>;
  remove(trip: string, user: string): Promise<void>;
  leave(trip: string): Promise<void>;
  shareOrders(trip: string, on: boolean): Promise<void>;
  /** 記下做了什麼(存中文的固定句型,顯示時才翻譯)。沒有旅伴就不記。money:和訂單、花費有關,沒有分享訂單的人看不到 */
  log(trip: string, what: string, money: boolean): Promise<void>;
  /** 有人改了就通知;回傳取消的函式 */
  watch(trip: string, tell: () => void): () => void;
}
export interface Repo {
  team: Team | null;
  kind: 'cloud' | 'local';
  /** 讀取時發生、需要告訴使用者一次的狀況 */
  notice?: string | null;
  trips(): Promise<Trip[]>;
  bundle(id: string): Promise<Bundle | null>;
  bundles(): Promise<Bundle[]>;
  createTrip(t: NewTrip): Promise<Trip>;
  updateTrip(id: string, p: Partial<NewTrip>): Promise<void>;
  deleteTrip(id: string): Promise<void>;
  savePlan(tripId: string, plan: Plan): Promise<void>;
  saveItem(i: New<Item>): Promise<void>;
  patchItems(tripId: string, list: { id: string; patch: ItemPatch }[]): Promise<void>;
  deleteItem(id: string): Promise<void>;
  saveBooking(b: New<Booking>): Promise<void>;
  /** 只改幾個欄位,不會蓋掉旅伴剛改的其他欄位。已經被刪掉就回傳 false */
  patchBooking(trip: string, id: string, p: Partial<Booking>): Promise<boolean>;
  patchExpense(trip: string, id: string, p: Partial<Expense>): Promise<boolean>;
  /** 勾一項待辦或點一個名字。兩個人同時點也都算數 */
  setMark(trip: string, item: string, list: 'todo' | 'people', key: string, on: boolean): Promise<void>;
  deleteBooking(id: string): Promise<void>;
  saveExpense(e: New<Expense>): Promise<void>;
  deleteExpense(id: string): Promise<void>;
  setTask(tripId: string, key: string, on: boolean): Promise<void>;
  messages(tripId: string): Promise<Message[]>;
  addMessages(tripId: string, m: Pick<Message, 'role' | 'content'>[]): Promise<void>;
  clearMessages(tripId: string): Promise<void>;
  favorites(): Promise<string[]>;
  setFavorite(placeId: string, on: boolean): Promise<void>;
  templates(): Promise<Template[]>;
  saveTemplate(t: Omit<Template, 'id'>): Promise<void>;
  deleteTemplate(id: string): Promise<void>;
  profile(): Promise<Profile>;
  saveProfile(p: Profile): Promise<void>;
  offers(): Promise<{ offers: Offer[]; refs: PriceRef[] }>;
  createLead(offer: Offer, trip: Trip): Promise<void>;
  wipe(): Promise<void>;
}

// ---------------------------------------------------------------- 單機
export type Db = { v: 1; trips: Trip[]; days: DayNote[]; items: Item[]; bookings: Booking[]; expenses: Expense[]; tasks: { trip_id: string; key: string }[]; messages: Message[]; favorites: string[]; templates: Template[]; profile: Profile };
const KEY = 'travelos.v1';
export const empty = (): Db => ({ v: 1, trips: [], days: [], items: [], bookings: [], expenses: [], tasks: [], messages: [], favorites: [], templates: [], profile: { display_name: '', notify: true } });
const uid = () => Crypto.randomUUID();
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** 丟掉壞掉的單筆資料,不讓一筆錯誤拖垮整個 App */
function repair(d: Db): Db {
  const list = <T,>(a: unknown): T[] => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object') : []) as T[];
  const trips = list<Trip>(d.trips).filter((t) => typeof t.id === 'string' && typeof t.destination === 'string').map((t) => {
    const dep = isDate(t.depart_date) ? t.depart_date : null, ret = dep && isDate(t.return_date) && t.return_date >= dep && dayDiff(dep, t.return_date) < MAX_DAYS ? t.return_date : null;
    return { ...t, title: t.title || `${t.destination}之旅`, needs: Array.isArray(t.needs) ? t.needs : [], styles: Array.isArray(t.styles) ? t.styles : [], depart_date: dep, return_date: ret, ...(t.origin ? { origin: cleanBase(t.origin) } : {}), ...(t.stops ? { stops: cleanStops(t.stops) } : {}), ...(t.memo ? { memo: cleanMemo(t.memo) } : {}) };
  });
  const ids = new Set(trips.map((t) => t.id)), own = <T extends { trip_id: string }>(a: unknown) => list<T>(a).filter((x) => ids.has(x.trip_id));
  return { ...d, trips, days: own(d.days), items: own(d.items), bookings: own<Booking>(d.bookings).map((b) => ({ ...b, start_local: isLocal(b.start_local) ? b.start_local : null, end_local: isLocal(b.end_local) ? b.end_local : null })), expenses: own<Expense>(d.expenses).filter((e) => Number.isFinite(e.amount) && isDate(e.spent_on)), tasks: own(d.tasks), messages: own(d.messages), templates: list<Template>(d.templates).filter((x) => typeof x.id === 'string' && typeof x.title === 'string'), favorites: Array.isArray(d.favorites) ? d.favorites.filter((x) => typeof x === 'string') : [], profile: { display_name: String(d.profile?.display_name ?? ''), notify: d.profile?.notify !== false, ...(d.profile?.home ? { home: cleanBase(d.profile.home) } : {}), ...(d.profile?.asks ? { asks: cleanAsks(d.profile.asks) } : {}) } };
}

/** 記住草稿的原定時間,並標記由系統命名的交通積木 */
function stampPlan(plan: Plan): Plan {
  return { days: plan.days.map((d) => ({ ...d, items: d.items.map((i, k) => {
    if (i.kind === 'transport') { const n = d.items.slice(k + 1).find((x) => x.kind !== 'transport' && x.kind !== 'memo'); return n && i.title.includes(n.title) ? { ...i, data: { ...i.data, auto: true } } : i; }
    return ['place', 'meal', 'free'].includes(i.kind) && i.start_time ? { ...i, data: { ...i.data, want: i.start_time } } : i;
  }) })) };
}

export class LocalRepo implements Repo {
  kind = 'local' as const; team: Team | null = null;
  protected db: Db | null = null;
  private loading: Promise<Db> | null = null;
  notice: string | null = null;
  protected memoryOnly = false;
  private queue: Promise<unknown> = Promise.resolve();

  private load(): Promise<Db> {
    if (this.db) return Promise.resolve(this.db);
    return (this.loading ??= (async () => {
      let raw: string | null = null;
      try { raw = await AsyncStorage.getItem(KEY); }
      catch {
        // 手機上讀取失敗時絕不能當成「沒有資料」,否則下一次存檔會把原本的旅程蓋掉
        if (Platform.OS !== 'web') { this.loading = null; throw new Error('讀不到裝置裡的資料，請重試；原本的資料不會被更動'); }
        this.memoryOnly = true; // 瀏覽器封鎖儲存空間(無痕模式等):只在記憶體中運作
      }
      let db = empty();
      if (raw) try { const p = JSON.parse(raw); if (p?.v !== 1 || !Array.isArray(p.trips)) throw 0; db = repair({ ...db, ...p }); }
      catch { await AsyncStorage.setItem(KEY + '.broken', raw).catch(() => {}); this.notice = '上次的資料檔損壞，已另外保留一份備份，並從空白開始'; } // 壞掉的資料留一份備份，不直接覆蓋
      return (this.db = db);
    })());
  }
  protected async write(f: (d: Db) => void) {
    const d = await this.load();
    f(d);
    if (this.memoryOnly) return;
    const s = JSON.stringify(d);
    this.queue = this.queue.catch(() => {}).then(() => AsyncStorage.setItem(KEY, s)); // 依序寫入，避免舊資料蓋掉新資料
    await this.queue.catch(() => { throw new Error('裝置儲存空間無法寫入，這次的變更關閉後可能不會保留'); });
  }
  protected toBundle(d: Db, trip: Trip): Bundle {
    const f = <T extends { trip_id: string }>(a: T[]) => a.filter((x) => x.trip_id === trip.id);
    return copy({ trip, days: f(d.days), items: f(d.items), bookings: f(d.bookings), expenses: f(d.expenses), tasks: f(d.tasks).map((x) => x.key) });
  }
  async trips() { return copy((await this.load()).trips); }
  async bundle(id: string) { const d = await this.load(); const t = d.trips.find((x) => x.id === id); return t ? this.toBundle(d, t) : null; }
  async bundles() { const d = await this.load(); return d.trips.map((t) => this.toBundle(d, t)); }
  async createTrip(t: NewTrip) { const trip: Trip = { ...t, id: uid(), created_at: new Date().toISOString() }; await this.write((d) => { d.trips.push(trip); }); return copy(trip); }
  async updateTrip(id: string, p: Partial<NewTrip>) { await this.write((d) => { const t = d.trips.find((x) => x.id === id); if (!t) throw new Error('找不到這趟旅程'); Object.assign(t, p); }); }
  async deleteTrip(id: string) {
    await this.write((d) => {
      d.trips = d.trips.filter((x) => x.id !== id);
      for (const k of ['days', 'items', 'bookings', 'expenses', 'tasks', 'messages'] as const) (d as any)[k] = (d[k] as { trip_id: string }[]).filter((x) => x.trip_id !== id);
    });
  }
  async savePlan(id: string, plan: Plan) {
    if (!plan.days.length) throw new Error('行程是空的');
    plan = stampPlan(plan);
    await this.write((d) => {
      d.days = d.days.filter((x) => x.trip_id !== id).concat(plan.days.map((x) => ({ trip_id: id, day_no: x.day_no, note: x.note })));
      d.items = d.items.filter((x) => x.trip_id !== id).concat(plan.days.flatMap((x) => x.items.map((i, n) => ({ ...i, id: uid(), trip_id: id, day_no: x.day_no, sort_order: n, done: false }))));
    });
  }
  private async save<T extends { id: string }>(k: 'items' | 'bookings' | 'expenses', row: New<T>) {
    await this.write((d) => { const a = d[k] as unknown as T[]; const i = a.findIndex((x) => x.id === row.id); if (i >= 0) a[i] = { ...a[i], ...row } as T; else a.push({ ...row, id: row.id ?? uid() } as T); });
  }
  private async del(k: 'items' | 'bookings' | 'expenses', id: string) { await this.write((d) => { (d as any)[k] = (d[k] as { id: string }[]).filter((x) => x.id !== id); }); }
  saveItem(i: New<Item>) { return this.save<Item>('items', i); }
  async patchItems(_trip: string, list: { id: string; patch: ItemPatch }[]) { await this.write((d) => { for (const { id, patch } of list) { const x = d.items.find((y) => y.id === id); if (x) Object.assign(x, patch); } }); }
  deleteItem(id: string) { return this.del('items', id); }
  saveBooking(b: New<Booking>) { return this.save<Booking>('bookings', b); }
  private async patch(k: 'bookings' | 'expenses', id: string, p: object) { let hit = false; await this.write((d) => { const x = (d[k] as { id: string }[]).find((y) => y.id === id); if (x) { Object.assign(x, p); hit = true; } }); return hit; }
  patchBooking(_t: string, id: string, p: Partial<Booking>) { return this.patch('bookings', id, p); }
  patchExpense(_t: string, id: string, p: Partial<Expense>) { return this.patch('expenses', id, p); }
  async setMark(_t: string, item: string, list: 'todo' | 'people', key: string, on: boolean) { await this.write((d) => { const x = d.items.find((y) => y.id === item)?.data; if (list === 'todo') x?.todo?.forEach((y) => { if (y.t === key) y.done = on; }); else x?.people?.forEach((y) => { if (y.name === key) y.here = on; }); }); }
  deleteBooking(id: string) { return this.del('bookings', id); }
  saveExpense(e: New<Expense>) { return this.save<Expense>('expenses', e); }
  deleteExpense(id: string) { return this.del('expenses', id); }
  async setTask(trip_id: string, key: string, on: boolean) { await this.write((d) => { d.tasks = d.tasks.filter((x) => !(x.trip_id === trip_id && x.key === key)); if (on) d.tasks.push({ trip_id, key }); }); }
  async messages(id: string) { return copy((await this.load()).messages.filter((m) => m.trip_id === id)); }
  async addMessages(trip_id: string, m: Pick<Message, 'role' | 'content'>[]) { await this.write((d) => { for (const x of m) d.messages.push({ ...x, id: uid(), trip_id, created_at: new Date().toISOString() }); }); }
  async clearMessages(id: string) { await this.write((d) => { d.messages = d.messages.filter((m) => m.trip_id !== id); }); }
  async favorites() { return copy((await this.load()).favorites); }
  async setFavorite(p: string, on: boolean) { await this.write((d) => { d.favorites = d.favorites.filter((x) => x !== p); if (on) d.favorites.push(p); }); }
  async templates() { return copy((await this.load()).templates); }
  async saveTemplate({ title, kind, area, duration_min, lat, lng, note, data }: Omit<Template, 'id'>) { const t = { title, kind, area, duration_min, lat, lng, note, data }; await this.write((d) => { d.templates.push({ ...t, id: uid() }); }); }
  async deleteTemplate(id: string) { await this.write((d) => { d.templates = d.templates.filter((x) => x.id !== id); }); }
  async profile() { return copy((await this.load()).profile); }
  async saveProfile(p: Profile) { await this.write((d) => { d.profile = p; }); }
  // 示範方案只在網頁試用與開發時出現,正式安裝檔不會有虛構業者
  async offers() { return Platform.OS === 'web' || __DEV__ ? { offers: demoOffers(todayStr()), refs: demoRefs(todayStr()) } : { offers: [], refs: [] }; }
  async createLead() { throw new Error('單機模式使用示範方案，不會真的送出資料'); }
  async wipe() { await this.write((d) => { Object.assign(d, empty()); }); }
}

// ---------------------------------------------------------------- 雲端
const READ_ONLY = '你在這趟旅程只能看，不能修改';
const ok = <T,>(r: { data: T; error: any }): NonNullable<T> => {
  if (r.error) {
    const m = r.error.message ?? ''; console.warn(m);
    throw new Error(/fetch|network/i.test(m) ? '網路連線有問題，請稍後再試' : /items changed/.test(m) ? '旅伴剛剛也改了行程，已換成最新的，請再試一次' : r.error.code === '42501' || /row-level security|trip not found/.test(m) ? READ_ONLY : '儲存或讀取失敗，請稍後再試');
  }
  return r.data as NonNullable<T>;
};
const fixItem = (i: any): Item => ({ ...i, start_time: i.start_time?.slice(0, 5) ?? null });
const fixBooking = (b: any): Booking => ({ ...b, start_local: b.start_local?.slice(0, 16) ?? null, end_local: b.end_local?.slice(0, 16) ?? null });

export class CloudRepo implements Repo {
  kind = 'cloud' as const; team: Team;
  /** 上次讀到的身分,寫入前先擋:資料庫對「沒有權限的更新」不會報錯,只會什麼都沒改 */
  private seen = new Map<string, { role: Role; others: number }>(); private home = new Map<string, string>(); private nth = 0;
  constructor(private sb: SupabaseClient) {
    const fail = (x: any) => { if (x?.error) throw new Error(x.error === 'busy' ? '試太多次了，請一小時後再試' : x.error === 'full' ? '這趟旅程已經滿 20 人了' : '邀請碼不對，或已經過期'); return x; };
    this.team = {
      invite: async (p_trip, p_role, p_fresh = false) => (ok(await sb.rpc('make_invite', { p_trip, p_role, p_fresh })) as any[])[0],
      stop: async (id) => { ok(await sb.from('trip_invites').delete().eq('trip_id', id)); },
      peek: async (p_code) => fail(ok(await sb.rpc('peek_invite', { p_code }))),
      join: async (p_code) => fail(ok(await sb.rpc('join_trip', { p_code }))).trip_id,
      sync: async (p_trip, p_day) => { const r = await sb.rpc('sync_trip', { p_trip, p_day }); if (r.error) ok(r); return r.data as Sync | null; },
      setRole: async (id, user, role) => { ok(await sb.from('trip_members').update({ role }).eq('trip_id', id).eq('user_id', user).select('role')); },
      remove: async (id, user) => { ok(await sb.from('trip_members').delete().eq('trip_id', id).eq('user_id', user)); },
      leave: async (id) => { ok(await sb.from('trip_members').delete().eq('trip_id', id).eq('user_id', (await this.uid()).id)); },
      shareOrders: async (id, share_orders) => { ok(await sb.from('trips').update({ share_orders }).eq('id', id).select('id').single()); },
      log: async (trip_id, what, money) => { if ((this.seen.get(trip_id)?.others ?? 0) > 0) await sb.from('trip_events').insert({ trip_id, what: what.slice(0, 160), money }); },
      watch: (id, tell) => { const ch = sb.channel(`tick-${id}-${++this.nth}`).on('postgres_changes', { event: '*', schema: 'public', table: 'trip_ticks', filter: `trip_id=eq.${id}` }, tell).subscribe(); return () => { sb.removeChannel(ch); }; },
    };
  }
  private async uid() { const { data } = await this.sb.auth.getSession(); if (!data.session) throw new Error('請重新登入'); return data.session.user; }
  private can(trip: string | undefined) { if (trip && this.seen.get(trip)?.role === 'viewer') throw new Error(READ_ONLY); }
  async trips() { return ok(await this.sb.from('trips').select('*').order('created_at')) as Trip[]; }
  private static SEL = '*, itinerary_days(*), itinerary_items(*), bookings(*), expenses(*), trip_tasks(key), trip_members(user_id, role), trip_ticks(rev)';
  private row({ itinerary_days, itinerary_items, bookings, expenses, trip_tasks, trip_members, trip_ticks, ...trip }: any, me: string): Bundle {
    const role: Role = trip.user_id === me ? 'owner' : trip_members.find((x: any) => x.user_id === me)?.role ?? 'viewer', others = trip_members.length, tick = Array.isArray(trip_ticks) ? trip_ticks[0] : trip_ticks;
    this.seen.set(trip.id, { role, others }); for (const x of [...itinerary_items, ...bookings, ...expenses]) this.home.set(x.id, trip.id);
    return { trip, days: itinerary_days, items: itinerary_items.map(fixItem), bookings: bookings.map(fixBooking), expenses, tasks: [...new Set<string>(trip_tasks.map((x: any) => x.key))], share: others ? { role, others, rev: Number(tick?.rev ?? 0), orders: role === 'owner' || trip.share_orders !== false } : null };
  }
  async bundle(id: string) { const r = await this.sb.from('trips').select(CloudRepo.SEL).eq('id', id).maybeSingle(); if (r.error) ok(r); return r.data ? this.row(r.data, (await this.uid()).id) : null; }
  async bundles() { const l = ok(await this.sb.from('trips').select(CloudRepo.SEL).order('created_at')) as any[], me = l.length ? (await this.uid()).id : ''; return l.map((x) => this.row(x, me)); }
  async createTrip(t: NewTrip) { return ok(await this.sb.from('trips').insert(t).select().single()) as Trip; }
  async updateTrip(id: string, p: Partial<NewTrip>) { this.can(id); ok(await this.sb.from('trips').update(p).eq('id', id).select('id').single()); }
  async deleteTrip(id: string) { ok(await this.sb.from('trips').delete().eq('id', id)); }
  async savePlan(id: string, plan: Plan) { this.can(id); ok(await this.sb.rpc('replace_plan', { p_trip: id, p_days: stampPlan(plan).days })); }
  async saveItem(i: New<Item>) { this.can(i.trip_id); ok(await this.sb.from('itinerary_items').upsert(i)); }
  async patchItems(trip: string, list: { id: string; patch: ItemPatch }[]) { this.can(trip); if (list.length) ok(await this.sb.rpc('patch_items', { p_trip: trip, p_items: list })); }
  async deleteItem(id: string) { this.can(this.home.get(id)); ok(await this.sb.from('itinerary_items').delete().eq('id', id)); }
  async saveBooking(b: New<Booking>) { this.can(b.trip_id); ok(await this.sb.from('bookings').upsert(b)); }
  private async patch(table: string, trip: string, id: string, p: object) { this.can(trip); return !Object.keys(p).length || (ok(await this.sb.from(table).update(p).eq('id', id).select('id')) as any[]).length > 0; }
  patchBooking(trip: string, id: string, p: Partial<Booking>) { return this.patch('bookings', trip, id, p); }
  patchExpense(trip: string, id: string, p: Partial<Expense>) { return this.patch('expenses', trip, id, p); }
  async setMark(p_trip: string, p_item: string, p_list: 'todo' | 'people', p_key: string, p_on: boolean) { this.can(p_trip); ok(await this.sb.rpc('set_mark', { p_trip, p_item, p_list, p_key, p_on })); }
  async deleteBooking(id: string) { this.can(this.home.get(id)); ok(await this.sb.from('bookings').delete().eq('id', id)); }
  async saveExpense(e: New<Expense>) { this.can(e.trip_id); ok(await this.sb.from('expenses').upsert(e)); }
  async deleteExpense(id: string) { this.can(this.home.get(id)); ok(await this.sb.from('expenses').delete().eq('id', id)); }
  async setTask(trip_id: string, key: string, on: boolean) {
    if (!ownKey(key)) this.can(trip_id);
    ok(on ? await this.sb.from('trip_tasks').upsert({ trip_id, key }) : await this.sb.from('trip_tasks').delete().eq('trip_id', trip_id).eq('key', key));
  }
  async messages(id: string) { return (ok(await this.sb.from('messages').select('*').eq('trip_id', id).order('created_at', { ascending: false }).limit(100)) as Message[]).reverse(); }
  async addMessages(trip_id: string, m: Pick<Message, 'role' | 'content'>[]) {
    const base = Date.now(); // 同一批用遞增時間，確保問答順序
    ok(await this.sb.from('messages').insert(m.map((x, i) => ({ trip_id, role: x.role, content: x.content.slice(0, 8000), created_at: new Date(base + i).toISOString() }))));
  }
  async clearMessages(id: string) { ok(await this.sb.from('messages').delete().eq('trip_id', id)); }
  async favorites() { return (ok(await this.sb.from('favorites').select('place_id')) as any[]).map((x) => x.place_id); }
  async setFavorite(place_id: string, on: boolean) { ok(on ? await this.sb.from('favorites').upsert({ place_id }, { onConflict: 'user_id,place_id' }) : await this.sb.from('favorites').delete().eq('place_id', place_id)); }
  async templates() { return ok(await this.sb.from('block_templates').select('id, title, kind, area, duration_min, lat, lng, note, data').order('created_at', { ascending: false }).limit(100)) as Template[]; }
  async saveTemplate({ title, kind, area, duration_min, lat, lng, note, data }: Omit<Template, 'id'>) { ok(await this.sb.from('block_templates').insert({ title, kind, area, duration_min, lat, lng, note, data })); }
  async deleteTemplate(id: string) { ok(await this.sb.from('block_templates').delete().eq('id', id)); }
  async profile() { const r = await this.sb.from('profiles').select('display_name, notify, home, asks').maybeSingle(); if (r.error) ok(r); return { display_name: r.data?.display_name ?? '', notify: r.data?.notify ?? true, home: cleanBase(r.data?.home), asks: cleanAsks(r.data?.asks) }; }
  async saveProfile(p: Profile) { ok(await this.sb.from('profiles').upsert({ ...p, user_id: (await this.uid()).id, updated_at: new Date().toISOString() })); }
  async offers() {
    const [o, r] = await Promise.all([this.sb.from('agency_offers').select('*, agency:agencies!inner(id,name,license_no,sponsored,website)'), this.sb.from('price_refs').select('*')]);
    return { offers: ok(o) as unknown as Offer[], refs: ok(r) as PriceRef[] };
  }
  async createLead(offer: Offer, trip: Trip) { ok(await this.sb.rpc('create_lead', { p_offer: offer.id, p_trip: trip.id })); }
  async wipe() { const r = await this.sb.functions.invoke('delete-account', { method: 'POST' }); if (r.error) throw new Error('刪除失敗，請稍後再試'); await this.sb.auth.signOut({ scope: 'local' }); }
}
const real: Repo = supabase ? new CloudRepo(supabase) : new LocalRepo();
/** 目前使用的資料來源。示範旅途進行時會換成記憶體裡的示範資料,結束再換回來 */
export let repo: Repo = real;
/** 讓旅伴看得到做了什麼。記不成不影響正在做的事 */
export const logAct = (trip: string, what: string, money = false) => { repo.team?.log(trip, what, money).catch(() => {}); };
export const swapRepo = (r: Repo | null) => { repo = r ?? real; };
