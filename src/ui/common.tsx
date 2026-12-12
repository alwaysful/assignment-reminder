import React from 'react';
import { Pressable, Text, View, ViewStyle, TextStyle, ScrollView } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useTheme } from './theme';

export { useTheme };

export function Button({
  title, onPress, kind = 'primary', small, style, disabled, a11y,
}: {
  title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft';
  small?: boolean; style?: ViewStyle; disabled?: boolean; a11y?: string;
}) {
  const { c, st } = useTheme();
  const bg = kind === 'primary' ? c.primary : kind === 'danger' ? c.danger : kind === 'soft' ? c.primarySoft : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? '#fff' : c.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? title}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        st.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        small && st.btnSmall, kind === 'ghost' && st.btnGhost, style,
      ]}
    >
      <Text style={[st.btnText, { color: fg }, small && { fontSize: 13 }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, color, active, onPress }: { label: string; color?: string; active?: boolean; onPress: () => void }) {
  const { c, st } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={label}
      style={[st.chip, active && { backgroundColor: color || c.primary, borderColor: color || c.primary }]}
    >
      {color && !active ? <View style={[st.dot, { backgroundColor: color }]} /> : null}
      <Text style={[st.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  const { st } = useTheme();
  return <Text style={[st.label, style]}>{children}</Text>;
}

/** 아래에서 올라오는 시트 공통 틀 */
export function Sheet({ children }: { children: React.ReactNode }) {
  const { st } = useTheme();
  return (
    <View style={st.sheet}>
      <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#64748b55', marginBottom: 12 }} />
      <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </View>
  );
}

/** 안드로이드 날짜/시간 선택 다이얼로그 */
export function pickDate(current: number, mode: 'date' | 'time', onPicked: (ms: number) => void) {
  DateTimePickerAndroid.open({
    value: new Date(current),
    mode,
    is24Hour: true,
    onChange: (e, d) => {
      if (e.type !== 'set' || !d) return;
      const base = new Date(current);
      if (mode === 'date') base.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
      else base.setHours(d.getHours(), d.getMinutes(), 0, 0);
      onPicked(base.getTime());
    },
  });
}
