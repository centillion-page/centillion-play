package page.centillion.play
import android.annotation.SuppressLint
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView

    /** Exposed to the page as window.CentillionAndroid */
    inner class Bridge {
        @JavascriptInterface fun version(): String = "1.0.0"
        @JavascriptInterface fun platform(): String = "android"
        @JavascriptInterface fun haptic(ms: Int = 30) {
            val v = getSystemService(Vibrator::class.java) ?: return
            if (Build.VERSION.SDK_INT >= 26)
                v.vibrate(VibrationEffect.createOneShot(ms.toLong().coerceIn(1, 500),
                    VibrationEffect.DEFAULT_AMPLITUDE))
            @Suppress("DEPRECATION") else v.vibrate(ms.toLong())
        }
        @JavascriptInterface fun fullscreen(on: Boolean) = runOnUiThread {
            val c = WindowInsetsControllerCompat(window, web)
            if (on) c.hide(WindowInsetsCompat.Type.systemBars())
            else c.show(WindowInsetsCompat.Type.systemBars())
        }
        @JavascriptInterface fun share(text: String, url: String) = runOnUiThread {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"; putExtra(Intent.EXTRA_TEXT, "$text $url")
            }, "Share"))
        }
        /** Page passes its Clerk session token so native API calls are authed. */
        @JavascriptInterface fun setClerkToken(token: String?) {
            CentillionApi.clerkToken = token?.takeIf { it.isNotBlank() }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = WebViewClient()
            webChromeClient = WebChromeClient()
            addJavascriptInterface(Bridge(), "CentillionAndroid")
        }
        setContentView(web)
        // Offline-first: bundled assets (copy index.html/app.js/sw.js into
        // app/src/main/assets/ before building — see android/README.md).
        // Online alternative: loadUrl("https://play.centillion.page/")
        web.loadUrl("file:///android_asset/index.html")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
}
