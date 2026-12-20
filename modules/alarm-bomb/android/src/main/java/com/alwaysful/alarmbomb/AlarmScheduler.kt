package com.alwaysful.alarmbomb

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build

object AlarmScheduler {
  const val CHANNEL_ID = "bomb_alarm_v1"
  const val ACTION_FIRE = "com.alwaysful.alarmbomb.FIRE"
  const val ACTION_STOP = "com.alwaysful.alarmbomb.STOP"
  const val ACTION_DONE = "com.alwaysful.alarmbomb.DONE"
  const val EXTRA_ID = "id"
  const val EXTRA_AID = "aid"

  fun notificationId(aid: String) = 0x4A0000 + (aid.hashCode() and 0xFFFF)

  private fun firePending(ctx: Context, a: BombAlarm, flags: Int): PendingIntent? {
    val i = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION_FIRE).putExtra(EXTRA_ID, a.id)
    return PendingIntent.getBroadcast(ctx, a.id.hashCode(), i, flags or PendingIntent.FLAG_IMMUTABLE)
  }

  fun canExact(ctx: Context): Boolean {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
  }

  private fun register(ctx: Context, a: BombAlarm) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = firePending(ctx, a, PendingIntent.FLAG_UPDATE_CURRENT) ?: return
    try {
      if (canExact(ctx)) {
        // 알람시계 알람: 도즈 모드에서도 정확히, 상태바에 알람 아이콘
        val show = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
        val showPi = show?.let { PendingIntent.getActivity(ctx, 1, it, PendingIntent.FLAG_IMMUTABLE) }
        am.setAlarmClock(AlarmManager.AlarmClockInfo(a.at, showPi), pi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.at, pi)
      }
    } catch (e: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.at, pi)
    }
  }

  private fun unregister(ctx: Context, a: BombAlarm) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    firePending(ctx, a, PendingIntent.FLAG_NO_CREATE)?.let { am.cancel(it); it.cancel() }
  }

  /** 기존 알람을 모두 지우고 새 목록으로 교체 */
  fun replaceAll(ctx: Context, list: List<BombAlarm>) {
    AlarmStore.all(ctx).forEach { unregister(ctx, it) }
    val now = System.currentTimeMillis()
    val done = AlarmStore.pendingDone(ctx) // 알람 화면에서 완료했지만 앱이 아직 반영 못 한 과제
    val future = list.filter { it.at > now - 30_000 && it.aid !in done }.sortedBy { it.at }.take(450)
    AlarmStore.save(ctx, future)
    future.forEach { register(ctx, it) }
  }

  /** 재부팅·시간 변경 뒤: 저장된 미래 알람 다시 등록 */
  fun restore(ctx: Context) {
    val now = System.currentTimeMillis()
    val list = AlarmStore.all(ctx).filter { it.at > now - 60_000 }
    AlarmStore.save(ctx, list)
    list.forEach { register(ctx, it) }
  }

  fun cancelForAssignment(ctx: Context, aid: String) {
    AlarmStore.all(ctx).filter { it.aid == aid }.forEach { unregister(ctx, it) }
    AlarmStore.remove(ctx) { it.aid == aid }
    stopRinging(ctx, aid)
  }

  fun stopRinging(ctx: Context, aid: String?) {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (aid != null) nm.cancel(notificationId(aid))
    else nm.activeNotifications.filter { it.notification.channelId == CHANNEL_ID }.forEach { nm.cancel(it.id) }
  }

  fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val ch = NotificationChannel(CHANNEL_ID, "💣 알람 폭탄 (계속 울림)", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "마감 직전 알람. 완료하거나 끌 때까지 알람 볼륨으로 계속 울려요."
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 900, 400, 900, 400, 900)
      lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
      setSound(soundUri(ctx), AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build())
    }
    nm.createNotificationChannel(ch)
  }

  fun soundUri(ctx: Context): Uri {
    val res = ctx.resources.getIdentifier("bomb", "raw", ctx.packageName)
    return if (res != 0) Uri.parse("android.resource://${ctx.packageName}/$res")
    else android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI
  }

  fun smallIcon(ctx: Context): Int {
    val res = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (res != 0) res else android.R.drawable.ic_lock_idle_alarm
  }
}
