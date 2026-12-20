package com.alwaysful.alarmbomb

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** 예약된 알람 목록과 "완료" 기록을 SharedPreferences 에 보관 (재부팅 후 재예약용) */
data class BombAlarm(
  val id: String,
  val at: Long,
  val aid: String,
  val title: String,
  val body: String,
  val url: String?,
  val timeoutMs: Long,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id); put("at", at); put("aid", aid); put("title", title); put("body", body)
    if (url != null) put("url", url)
    put("timeoutMs", timeoutMs)
  }

  companion object {
    fun fromJson(o: JSONObject) = BombAlarm(
      id = o.getString("id"),
      at = o.getLong("at"),
      aid = o.getString("aid"),
      title = o.optString("title", "💣 알람 폭탄"),
      body = o.optString("body", ""),
      url = if (o.has("url")) o.getString("url") else null,
      timeoutMs = o.optLong("timeoutMs", 0L),
    )
  }
}

object AlarmStore {
  private const val PREFS = "alarm_bomb"
  private const val KEY_ALARMS = "alarms"
  private const val KEY_DONE = "done_ids"

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun all(ctx: Context): List<BombAlarm> {
    val raw = prefs(ctx).getString(KEY_ALARMS, "[]") ?: "[]"
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).map { BombAlarm.fromJson(arr.getJSONObject(it)) }
    } catch (e: Exception) { emptyList() }
  }

  @Synchronized
  fun save(ctx: Context, list: List<BombAlarm>) {
    val arr = JSONArray()
    list.forEach { arr.put(it.toJson()) }
    prefs(ctx).edit().putString(KEY_ALARMS, arr.toString()).apply()
  }

  @Synchronized
  fun remove(ctx: Context, pred: (BombAlarm) -> Boolean) {
    save(ctx, all(ctx).filterNot(pred))
  }

  @Synchronized
  fun addDone(ctx: Context, aid: String) {
    val set = prefs(ctx).getStringSet(KEY_DONE, emptySet())!!.toMutableSet()
    set.add(aid)
    prefs(ctx).edit().putStringSet(KEY_DONE, set).apply()
  }

  @Synchronized
  fun pendingDone(ctx: Context): Set<String> = prefs(ctx).getStringSet(KEY_DONE, emptySet())!!.toSet()

  @Synchronized
  fun consumeDone(ctx: Context): List<String> {
    val set = prefs(ctx).getStringSet(KEY_DONE, emptySet())!!.toList()
    prefs(ctx).edit().remove(KEY_DONE).apply()
    return set
  }
}
