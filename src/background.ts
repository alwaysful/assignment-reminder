// 롤링 예약: 전체 알림 계획은 앱이 계산해 두고, 폰 예약 한도(약 500개) 안에서
// "가까운 것부터" 예약한다. 백그라운드 작업이 주기적으로 깨어나 빈 자리를 다시 채운다.
// (안드로이드는 백그라운드 실행 시각을 보장하지 않으므로 넉넉히 미리 예약 + 앱 열 때/백그라운드 때 리필하는 하이브리드)
import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import { loadData, saveData } from './storage';
import { rescheduleAll, countWanted, countScheduled, takeNativeDone } from './notifications';

export const REFILL_TASK = 'assignment-reminder-refill';

TaskManager.defineTask(REFILL_TASK, async () => {
  try {
    let data = await loadData();
    // 알람 화면에서 완료한 과제 먼저 반영
    const fixed = takeNativeDone(data);
    if (fixed) { data = fixed; await saveData(data); await rescheduleAll(data); return BackgroundTask.BackgroundTaskResult.Success; }
    const scheduled = await countScheduled();
    // 예약돼 있어야 할 개수보다 적으면(=한도 때문에 못 걸어둔 게 있으면) 다시 채운다
    if (scheduled < countWanted(data)) await rescheduleAll(data);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerRefillTask() {
  try {
    if (await TaskManager.isTaskRegisteredAsync(REFILL_TASK)) return;
    await BackgroundTask.registerTaskAsync(REFILL_TASK, { minimumInterval: 30 }); // 분 단위, 시스템이 더 늦출 수 있음
  } catch (e) {
    console.warn('background task register failed', e);
  }
}
