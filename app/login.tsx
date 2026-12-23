import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Field, Gap, H1, M, Screen, T, useToast } from '@/lib/ui';
import { Scene } from '@/lib/Scene';
import { supabase } from '@/lib/supabase';

const MSG: [RegExp, string][] = [[/invalid login/i, 'Email 或密碼不正確'], [/not confirmed/i, '請先到信箱點擊確認信'], [/already registered/i, '這個 Email 已經註冊過了'], [/password/i, '密碼不符合要求，請至少使用 8 個字元'], [/rate|too many|seconds/i, '嘗試太多次，請稍後再試'], [/email/i, 'Email 格式不正確'], [/fetch|network/i, '網路連線有問題']];
const zh = (m: string) => MSG.find(([r]) => r.test(m))?.[1] ?? '登入失敗，請稍後再試';

export default function Login() {
  const toast = useToast();
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState<'in' | 'up' | 'send' | 'reset' | null>(null);
  const [forgot, setForgot] = useState<0 | 1 | 2>(0), [code, setCode] = useState('');
  const validMail = /^\S+@\S+\.\S+$/.test(email.trim());
  async function sendCode() {
    if (!validMail) return toast('請輸入註冊時的 Email', 'bad');
    setBusy('send');
    try { const { error } = await supabase!.auth.resetPasswordForEmail(email.trim()); if (error) toast(zh(error.message), 'bad'); else { setForgot(2); setPw(''); toast('如果這個 Email 有註冊，驗證碼會寄到信箱'); } }
    catch { toast('網路連線有問題', 'bad'); } finally { setBusy(null); }
  }
  async function reset() {
    if (!/^\d{6,8}$/.test(code.normalize('NFKC').trim())) return toast('請輸入信件裡的驗證碼', 'bad');
    if (pw.length < 8) return toast('新密碼至少需要 8 個字元', 'bad');
    setBusy('reset');
    try {
      const a = supabase!.auth, v = await a.verifyOtp({ email: email.trim(), token: code.normalize('NFKC').trim(), type: 'recovery' });
      if (v.error) return toast('驗證碼不正確或已過期', 'bad');
      const u = await a.updateUser({ password: pw });
      toast(u.error ? '已登入，但密碼沒有更新成功，請再試一次忘記密碼' : '密碼已更新', u.error ? 'bad' : 'ok');
    } catch { toast('網路連線有問題', 'bad'); } finally { setBusy(null); }
  }
  async function go(k: 'in' | 'up') {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast('請輸入正確的 Email', 'bad');
    if (k === 'up' && pw.length < 8) return toast('密碼至少需要 8 個字元', 'bad');
    setBusy(k);
    try {
      const a = supabase!.auth, cred = { email: email.trim(), password: pw };
      const { data, error } = k === 'in' ? await a.signInWithPassword(cred) : await a.signUp(cred);
      if (error) toast(zh(error.message), 'bad'); else if (data.user?.identities?.length === 0) toast('這個 Email 已經註冊過了，請直接登入', 'bad'); else if (!data.session) toast('註冊完成，請到信箱點擊確認信後再登入');
    } catch { toast('網路連線有問題', 'bad'); } finally { setBusy(null); }
  }
  return (
    <Screen pad={false}>
      <Scene dest="東京" height={230} />
      <View style={{ padding: 16 }}>
        <H1>TravelOS</H1><T>一個 App，管理整趟旅程。</T><Gap h={16} />
        {forgot ? <Card>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" editable={forgot === 1} />
          {forgot === 2 && <><Field label="信件裡的驗證碼" value={code} onChangeText={setCode} keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" maxLength={8} /><Field label="新密碼" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" hint="至少 8 個字元" /></>}
          {forgot === 1 ? <Btn title="寄驗證碼給我" busy={busy === 'send'} onPress={sendCode} /> : <Btn title="更新密碼並登入" busy={busy === 'reset'} onPress={reset} />}
          <Btn kind="text" small title="回到登入" onPress={() => { setForgot(0); setPw(''); setCode(''); }} />
        </Card> : <Card>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
          <Field label="密碼" value={pw} onChangeText={setPw} secureTextEntry autoComplete="password" hint="註冊時至少 8 個字元" />
          <Btn title="登入" busy={busy === 'in'} disabled={!!busy} onPress={() => go('in')} /><Gap h={8} />
          <Btn title="註冊新帳號" kind="soft" busy={busy === 'up'} disabled={!!busy} onPress={() => go('up')} />
          <Btn kind="text" small title="忘記密碼" onPress={() => setForgot(1)} />
        </Card>}
        <M>你的旅程資料只有你和你邀請的旅伴看得到。使用 AI 功能前會先徵求你的同意。</M>
      </View>
    </Screen>
  );
}
