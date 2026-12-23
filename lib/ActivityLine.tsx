import { ActivityIndicator } from 'react-native';
import { M, Row, useC } from './ui';
export const ActivityLine = ({ text }: { text: string }) => { const c = useC(); return <Row style={{ marginBottom: 12 }}><ActivityIndicator color={c.brand} /><M style={{ fontSize: 15 }}>{text}</M></Row>; };
