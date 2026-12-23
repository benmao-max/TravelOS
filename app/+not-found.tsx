import { Redirect } from 'expo-router';
// 開到不存在的頁面（失效的連結、嵌入環境的特殊網址）一律回首頁
export default function NotFound() { return <Redirect href="/" />; }
