import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { demoOn } from './demo/state';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
/** 沒填 .env 時為 null,App 以單機模式執行(資料只存在這台裝置) */
export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })
  : null;
/** 現在能不能用雲端。示範旅途進行中一律不連線,也不花使用次數 */
export const online = () => (demoOn() ? null : supabase);
