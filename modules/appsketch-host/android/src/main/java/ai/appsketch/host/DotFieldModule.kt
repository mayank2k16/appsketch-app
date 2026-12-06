package ai.appsketch.host

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import kotlin.math.ceil

/**
 * Home's dot fields on Android, drawn natively: one anti-aliased circle per
 * dot straight onto the canvas (hardware-accelerated draw ops, no bitmap).
 *
 * Why: react-native-svg paints each <Svg> in software into a full-screen
 * bitmap, and Home stacks 24 of those dot layers. On a Galaxy M14 the
 * renderer spent ~900 ms a frame on them (2026-12-05) — the 11 MB bitmaps
 * overflowed the GPU texture cache and were re-uploaded every frame,
 * whether drawn as SVG, cached textures or images. Circles cost a few
 * hundred draw ops and no texture memory.
 *
 * Same geometry as the SVG <Pattern> it replaces (TwinkleDots.tsx): a tile
 * of `block`×`block` cells, `step` apart, repeating from (`originX`,
 * `originY`) in both directions; `cells` lists the [col, row] pairs of the
 * tile that this layer draws, as a flat array. All lengths in dp.
 */
class DotFieldView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  var color: Int = Color.WHITE
  var radius = 1f
  var step = 10f
  var originX = 0f
  var originY = 0f
  var block = 4
  var cells = IntArray(0)

  init {
    setWillNotDraw(false)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (cells.size < 2 || step <= 0f || block <= 0) return
    val d = resources.displayMetrics.density
    val w = width / d
    val h = height / d
    val tile = step * block
    paint.color = color
    val r = radius * d
    // First tile at or before 0, aligned to the pattern origin.
    val x0 = originX - ceil(originX / tile) * tile
    val y0 = originY - ceil(originY / tile) * tile
    val cols = ceil((w - x0) / tile).toInt() + 1
    val rows = ceil((h - y0) / tile).toInt() + 1
    for (ty in 0 until rows) {
      val oy = y0 + ty * tile
      for (tx in 0 until cols) {
        val ox = x0 + tx * tile
        var i = 0
        while (i + 1 < cells.size) {
          val cx = ox + cells[i] * step + step / 2f
          val cy = oy + cells[i + 1] * step + step / 2f
          if (cx + radius >= 0f && cx - radius <= w && cy + radius >= 0f && cy - radius <= h) {
            canvas.drawCircle(cx * d, cy * d, r, paint)
          }
          i += 2
        }
      }
    }
  }

  fun changed() = invalidate()
}

class DotFieldModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppSketchDotField")

    /**
     * Asks Android for the display mode closest to [hz] at the current
     * resolution (e.g. 60 on a 90/120 Hz phone). A weak GPU that needs
     * 12-14 ms a frame misses every 11.1 ms (90 Hz) deadline and stutters
     * between 45 and 90 fps; at 60 Hz (16.6 ms) it keeps every frame.
     * Returns the refresh rate chosen, or 0 if nothing changed.
     */
    Function("preferRefreshRate") { hz: Double ->
      val activity = appContext.currentActivity ?: return@Function 0.0
      @Suppress("DEPRECATION")
      val display = (if (android.os.Build.VERSION.SDK_INT >= 30) activity.display
        else activity.windowManager.defaultDisplay) ?: return@Function 0.0
      val current = display.mode
      val mode = display.supportedModes
        .filter { it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight }
        .minByOrNull { kotlin.math.abs(it.refreshRate - hz) } ?: return@Function 0.0
      activity.runOnUiThread {
        val lp = activity.window.attributes
        lp.preferredDisplayModeId = mode.modeId
        activity.window.attributes = lp
      }
      mode.refreshRate.toDouble()
    }

    View(DotFieldView::class) {
      Prop("color") { view: DotFieldView, value: String ->
        view.color = try { Color.parseColor(value) } catch (_: Exception) { Color.WHITE }
        view.changed()
      }
      Prop("radius") { view: DotFieldView, value: Float -> view.radius = value; view.changed() }
      Prop("step") { view: DotFieldView, value: Float -> view.step = value; view.changed() }
      Prop("originX") { view: DotFieldView, value: Float -> view.originX = value; view.changed() }
      Prop("originY") { view: DotFieldView, value: Float -> view.originY = value; view.changed() }
      Prop("block") { view: DotFieldView, value: Int -> view.block = value; view.changed() }
      Prop("cells") { view: DotFieldView, value: IntArray -> view.cells = value; view.changed() }
    }
  }
}
