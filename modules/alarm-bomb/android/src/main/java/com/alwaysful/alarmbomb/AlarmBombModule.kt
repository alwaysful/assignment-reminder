package com.alwaysful.alarmbomb

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AlarmBombModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AlarmBomb")

    /** list: [{ id, at, aid, title, body, url?, timeoutMs }] 로 전체 교체 */
    Function("setAlarms") { list: List<Map<String, Any?>> ->
      val alarms = list.mapNotNull { m ->
        val id = m["id"] as? String ?: return@mapNotNull null
        val aid = m["aid"] as? String ?: return@mapNotNull null
        val at = (m["at"] as? Number)?.toLong() ?: return@mapNotNull null
        BombAlarm(id, at, aid, (m["title"] as? String) ?: "💣 알람 폭탄", (m["body"] as? String) ?: "",
          m["url"] as? String, (m["timeoutMs"] as? Number)?.toLong() ?: 0L)
      }
      AlarmScheduler.ensureChannel(context)
      AlarmScheduler.replaceAll(context, alarms)
      alarms.size
    }

    Function("count") { AlarmStore.all(context).size }

    Function("cancelForAssignment") { aid: String -> AlarmScheduler.cancelForAssignment(context, aid) }

    Function("stopAll") { AlarmScheduler.stopRinging(context, null) }

    /** 알람 화면의 "완료"로 끝낸 과제 id (한 번 읽으면 비워짐) */
    Function("consumeDone") { AlarmStore.consumeDone(context) }

    Function("canUseFullScreenIntent") {
      if (Build.VERSION.SDK_INT < 34) true
      else (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).canUseFullScreenIntent()
    }

    Function("openFullScreenSettings") {
      val i = if (Build.VERSION.SDK_INT >= 34)
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}"))
      else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { context.startActivity(i) } catch (_: Exception) {
        context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    /** 테스트: seconds 뒤 알람 한 번 */
    Function("testRing") { seconds: Int ->
      val a = BombAlarm("test_${System.currentTimeMillis()}", System.currentTimeMillis() + seconds * 1000L,
        "__test__", "💣 테스트 알람", "이렇게 울려요. 완료나 끄기를 누르면 멈춰요.", null, 60_000L)
      AlarmScheduler.ensureChannel(context)
      AlarmScheduler.replaceAll(context, AlarmStore.all(context) + a)
    }
  }
}
