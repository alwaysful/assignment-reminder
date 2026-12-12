import React from 'react';
import { Text, View, Pressable } from 'react-native';

/** 화면에서 예기치 못한 오류가 나도 앱이 하얗게 죽지 않게 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('UI error', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, backgroundColor: '#0f172a' }}>
        <Text style={{ fontSize: 48 }}>😵</Text>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 12 }}>문제가 생겼어요</Text>
        <Text style={{ color: '#94a3b8', textAlign: 'center', marginTop: 8 }}>
          예약된 알림은 그대로 울려요. 아래 버튼을 눌러 다시 시도해 주세요.
        </Text>
        <Text style={{ color: '#64748b', fontSize: 11, marginTop: 10 }}>{String(this.state.error.message).slice(0, 200)}</Text>
        <Pressable accessibilityRole="button" onPress={() => this.setState({ error: null })}
          style={{ marginTop: 20, backgroundColor: '#f97316', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }
}
