package com.alwaysful.alarmbomb

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    when (intent.action) {
      AlarmScheduler.ACTION_FIRE -> fire(ctx, intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return)
      AlarmScheduler.ACTION_STOP -> AlarmScheduler.stopRinging(ctx, intent.getStringExtra(AlarmScheduler.EXTRA_AID))
      AlarmScheduler.ACTION_DONE -> {
        val aid = intent.getStringExtra(AlarmScheduler.EXTRA_AID) ?: return
        AlarmStore.addDone(ctx, aid)
        AlarmScheduler.cancelForAssignment(ctx, aid)
      }
    }
  }

  private fun fire(ctx: Context, id: String) {
    val a = AlarmStore.all(ctx).firstOrNull { it.id == id } ?: return
    AlarmStore.remove(ctx) { it.id == id }
    showRinging(ctx, a)
  }

  companion object {
    fun showRinging(ctx: Context, a: BombAlarm) {
      AlarmScheduler.ensureChannel(ctx)
      val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val nid = AlarmScheduler.notificationId(a.aid)

      val full = Intent(ctx, AlarmActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
        .putExtra("aid", a.aid).putExtra("title", a.title).putExtra("body", a.body).putExtra("url", a.url)
      val fullPi = PendingIntent.getActivity(ctx, nid, full, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

      val stopPi = PendingIntent.getBroadcast(ctx, nid + 1,
        Intent(ctx, AlarmReceiver::class.java).setAction(AlarmScheduler.ACTION_STOP).putExtra(AlarmScheduler.EXTRA_AID, a.aid),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val donePi = PendingIntent.getBroadcast(ctx, nid + 2,
        Intent(ctx, AlarmReceiver::class.java).setAction(AlarmScheduler.ACTION_DONE).putExtra(AlarmScheduler.EXTRA_AID, a.aid),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

      val b = Notification.Builder(ctx, AlarmScheduler.CHANNEL_ID)
        .setSmallIcon(AlarmScheduler.smallIcon(ctx))
        .setColor(Color.parseColor("#ef4444"))
        .setContentTitle(a.title)
        .setContentText(a.body)
        .setStyle(Notification.BigTextStyle().bigText(a.body))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(false)
        // 자체 그룹: Android 16 자동 묶음(autogroup)에 들어가면 소리·전체화면이 꺼지는 문제 방지
        .setGroup("bomb_alarm_" + a.aid)
        .setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
        .setOnlyAlertOnce(false)
        .setFullScreenIntent(fullPi, true)
        .setContentIntent(fullPi)
        .addAction(Notification.Action.Builder(null, "✅ 완료", donePi).build())
        .addAction(Notification.Action.Builder(null, "🔕 끄기", stopPi).build())
      if (a.timeoutMs > 0) b.setTimeoutAfter(a.timeoutMs)

      val n = b.build()
      n.flags = n.flags or Notification.FLAG_INSISTENT // 끌 때까지 소리 반복
      nm.notify(nid, n)
    }
  }
}

class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    AlarmScheduler.restore(ctx)
  }
}
