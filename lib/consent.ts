// 第一次使用雲端 AI 前,清楚說明會傳送什麼、給誰,由使用者決定。之後可在「我的」更改。
import { tx } from './i18n.ts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { online } from './supabase';
import { useAsk } from './ui';

const KEY = 'travelos.ai-consent';
export const AI_TERMS = '會傳送你輸入的文字、AI 記得的調整，以及這趟旅程的目的地、日期、人數、預算、需求、行程，和訂單的名稱、時間、地點，給 Anthropic 的 Claude 產生回覆。用翻譯功能時，也會傳送你拍的菜單或招牌照片。訂位代號、訂單金額與票卡夾裡的圖片不會傳送。';
export const getConsent = async () => { try { return await AsyncStorage.getItem(KEY); } catch { return null; } };
export const setConsent = async (v: 'yes' | 'no') => { try { await AsyncStorage.setItem(KEY, v); } catch { /* 存不了就下次再問 */ } };

/** 回傳可否使用 AI。網頁試用版由 Claude 頁面自己詢問,這裡直接放行 */
export function useAiConsent() {
  const ask = useAsk();
  return useCallback(async () => {
    if (!online()) return true;
    const v = await getConsent();
    if (v) return v === 'yes';
    const yes = await ask({ title: '要使用 AI 功能嗎？', body: tx`${AI_TERMS}不使用 AI 也能規劃，會改用內建規則。`, yes: '同意使用', no: '先不要' });
    await setConsent(yes ? 'yes' : 'no');
    return yes;
  }, [ask]);
}
