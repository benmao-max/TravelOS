/** 每個人各自確認的事(護照、保險、上網、行李、出門前確認):旅伴做完了不代表自己也做完,所以不共享。和資料庫的 own_key 一致 */
export const OWN = ['passport', 'insurance', 'esim', 'money', 'offline', 'checkin', 'hide_agency'];
export const ownKey = (k: string) => k.startsWith('pack') || k.startsWith('fly:') || k.startsWith('lead_') || OWN.includes(k);
