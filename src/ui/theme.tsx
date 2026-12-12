import React, { createContext, useContext, useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

export interface Palette {
  dark: boolean;
  bg: string;
  card: string;
  text: string;
  sub: string;
  line: string;
  primary: string;
  primarySoft: string;
  danger: string;
  bomb: string;
  ok: string;
  input: string;
  warnBg: string;
  warnLine: string;
  warnText: string;
  chipIdle: string;
  pillIdle: string;
  urgentBg: string;
  urgentText: string;
  code: string;
}

export const LIGHT: Palette = {
  dark: false,
  bg: '#f4f5f9', card: '#ffffff', text: '#111827', sub: '#6b7280', line: '#e5e7eb',
  primary: '#4f46e5', primarySoft: '#eef2ff', danger: '#ef4444', bomb: '#dc2626', ok: '#16a34a',
  input: '#ffffff', warnBg: '#fef2f2', warnLine: '#fecaca', warnText: '#7f1d1d',
  chipIdle: '#ffffff', pillIdle: '#f1f5f9', urgentBg: '#ffedd5', urgentText: '#c2410c', code: '#111827',
};

export const DARK: Palette = {
  dark: true,
  bg: '#0b1120', card: '#151e31', text: '#f1f5f9', sub: '#94a3b8', line: '#26324a',
  primary: '#818cf8', primarySoft: '#1e2550', danger: '#f87171', bomb: '#ef4444', ok: '#4ade80',
  input: '#0f172a', warnBg: '#3a1418', warnLine: '#7f1d1d', warnText: '#fecaca',
  chipIdle: '#0f172a', pillIdle: '#1e293b', urgentBg: '#43260f', urgentText: '#fdba74', code: '#020617',
};

function makeStyles(c: Palette) {
  return StyleSheet.create({
    btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    btnSmall: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 9, minHeight: 34 },
    btnGhost: { borderWidth: 1, borderColor: c.line },
    btnText: { fontSize: 15, fontWeight: '700' },
    chip: {
      flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingHorizontal: 12,
      borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.chipIdle, marginRight: 8, marginBottom: 8,
    },
    chipText: { fontSize: 14, color: c.text, fontWeight: '600' },
    dot: { width: 9, height: 9, borderRadius: 5, marginRight: 6 },
    label: { fontSize: 13, color: c.sub, fontWeight: '700', marginTop: 16, marginBottom: 8 },
    input: {
      borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11,
      fontSize: 16, color: c.text, backgroundColor: c.input,
    },
    sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: c.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, maxHeight: '92%' },
    sheetTitle: { fontSize: 20, fontWeight: '800', color: c.text },
    row: { flexDirection: 'row', alignItems: 'center' },
    card: { backgroundColor: c.card, borderRadius: 18, padding: 14, marginBottom: 14 },
    text: { color: c.text },
    sub: { color: c.sub },
  });
}

export type Styles = ReturnType<typeof makeStyles>;
const Ctx = createContext<{ c: Palette; st: Styles }>({ c: LIGHT, st: makeStyles(LIGHT) });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const value = useMemo(() => {
    const c = scheme === 'dark' ? DARK : LIGHT;
    return { c, st: makeStyles(c) };
  }, [scheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
