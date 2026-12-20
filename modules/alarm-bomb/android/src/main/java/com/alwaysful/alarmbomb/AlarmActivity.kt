package com.alwaysful.alarmbomb

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** 잠금화면 위에 뜨는 알람 화면 */
class AlarmActivity : Activity() {
  private var aid: String? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true); setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    render(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    render(intent)
  }

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

  private fun button(text: String, bg: String, fg: String = "#ffffff", onClick: () -> Unit) = Button(this).apply {
    this.text = text
    textSize = 20f
    setTextColor(Color.parseColor(fg))
    isAllCaps = false
    background = GradientDrawable().apply { cornerRadius = dp(16).toFloat(); setColor(Color.parseColor(bg)) }
    setPadding(dp(16), dp(18), dp(16), dp(18))
    layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(14) }
    setOnClickListener { onClick() }
  }

  private fun render(i: Intent) {
    aid = i.getStringExtra("aid")
    val title = i.getStringExtra("title") ?: "💣 알람 폭탄"
    val body = i.getStringExtra("body") ?: ""
    val url = i.getStringExtra("url")

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(28), dp(48), dp(28), dp(48))
      setBackgroundColor(Color.parseColor("#7f1d1d"))
    }
    root.addView(TextView(this).apply { text = "💣"; textSize = 84f; gravity = Gravity.CENTER })
    root.addView(TextView(this).apply {
      text = title; textSize = 28f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); gravity = Gravity.CENTER
      setPadding(0, dp(12), 0, dp(8))
    })
    root.addView(TextView(this).apply { text = body; textSize = 18f; setTextColor(Color.parseColor("#fecaca")); gravity = Gravity.CENTER })
    root.addView(button("✅ 완료 (폭탄 멈추기)", "#16a34a") {
      aid?.let { AlarmStore.addDone(this, it); AlarmScheduler.cancelForAssignment(this, it) }
      openApp(null); finish()
    })
    if (url != null) root.addView(button("📤 제출하러 가기", "#1d4ed8") {
      aid?.let { AlarmScheduler.stopRinging(this, it) }
      openApp(url); finish()
    })
    root.addView(button("🔕 이번 알람만 끄기", "#ffffff", "#7f1d1d") {
      aid?.let { AlarmScheduler.stopRinging(this, it) }
      finish()
    })
    root.addView(TextView(this).apply {
      text = "끄기는 이번 알람만 멈춰요. 다음 폭탄은 또 울려요. 완료해야 멈춰요!"
      textSize = 13f; setTextColor(Color.parseColor("#fca5a5")); gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, 0)
    })
    setContentView(root)
  }

  private fun openApp(url: String?) {
    val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    val go = {
      val target = if (url != null) Intent(Intent.ACTION_VIEW, Uri.parse(url))
      else packageManager.getLaunchIntentForPackage(packageName)
      target?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { if (target != null) startActivity(target) } catch (_: Exception) {}
    }
    if (km.isKeyguardLocked && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
        override fun onDismissSucceeded() { go() }
      })
    } else go()
  }
}
