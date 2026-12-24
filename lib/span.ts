import { tx } from './i18n.ts';

export const span = (m: number) => { const a = Math.abs(m), d = Math.floor(a / 1440), h = Math.floor((a % 1440) / 60), r = a % 60; return d ? tx`${d} 天${h ? tx` ${h} 小時` : ''}` : h ? tx`${h} 小時${r ? tx` ${r} 分` : ''}` : tx`${r} 分鐘`; };
