import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppData, emptyData } from './model';

const KEY = 'assignment-reminder:data:v1';
const TUTORIAL_KEY = 'assignment-reminder:tutorial-done:v1';

export async function loadData(): Promise<AppData> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return emptyData();
    const d = JSON.parse(raw);
    return { ...emptyData(), ...d };
  } catch {
    return emptyData();
  }
}

export async function saveData(d: AppData) {
  await AsyncStorage.setItem(KEY, JSON.stringify(d));
}

export async function isTutorialDone() {
  return (await AsyncStorage.getItem(TUTORIAL_KEY)) === '1';
}

export async function setTutorialDone() {
  await AsyncStorage.setItem(TUTORIAL_KEY, '1');
}
