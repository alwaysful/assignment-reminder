import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

export interface NativeBombAlarm {
  id: string;
  at: number;
  aid: string;
  title: string;
  body: string;
  url?: string;
  /** 이 시간이 지나면 울리던 알람을 자동으로 멈춤 (다음 폭탄이 다시 울림) */
  timeoutMs: number;
}

interface AlarmBombNative {
  setAlarms(list: NativeBombAlarm[]): number;
  count(): number;
  cancelForAssignment(aid: string): void;
  stopAll(): void;
  consumeDone(): string[];
  canUseFullScreenIntent(): boolean;
  openFullScreenSettings(): void;
  testRing(seconds: number): void;
}

/** 안드로이드 네이티브 알람. Expo Go·웹에서는 null */
export const AlarmBomb: AlarmBombNative | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<AlarmBombNative>('AlarmBomb') : null;
