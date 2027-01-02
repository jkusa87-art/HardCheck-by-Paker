package io.github.jkusa87art.hardcheck

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/** HardCheck by Paker na Androida: ten sam interfejs co strona (folder web/), uruchamiany offline z zasobów aplikacji. */
class MainActivity : Activity() {
    private companion object { var goneAt = -60_000L }
    private lateinit var web: WebView
    private var pending: PermissionRequest? = null
    private fun isLocalOrigin(uri: Uri): Boolean =
        uri.scheme == "https" && uri.host == "appassets.androidplatform.net" && (uri.port == -1 || uri.port == 443)
    private fun supportedResources(req: PermissionRequest): Boolean =
        isLocalOrigin(req.origin) && req.resources.isNotEmpty() && req.resources.all {
            it == PermissionRequest.RESOURCE_VIDEO_CAPTURE || it == PermissionRequest.RESOURCE_AUDIO_CAPTURE
        }


    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // https://appassets.androidplatform.net to bezpieczny kontekst – kamera, mikrofon i czujniki działają jak w przeglądarce
        val loader = WebViewAssetLoader.Builder().addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B101B"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webViewClient = object : WebViewClient() {
                /* Gdy systemowi zabraknie pamięci, zamyka proces strony. Bez tej obsługi Android zamykał wtedy cały program. */
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    android.util.Log.w("PakerHardCheck", "WebView renderer gone, crash=" + detail.didCrash())
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    gone = true; if (shown) window.decorView.post { revive() }
                    return true
                }
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(r.url)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                    if (isLocalOrigin(r.url)) return false
                    if (r.isForMainFrame && r.url.scheme == "https") {
                        try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: Exception) { }
                    }
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
            // bez domyślnego szarego obrazka ze strzałką w pustym filmie
            override fun getDefaultVideoPoster(): android.graphics.Bitmap = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888)
                override fun onPermissionRequest(req: PermissionRequest) {
                    if (!supportedResources(req) || pending != null) { req.deny(); return }
                    val need = mutableListOf<String>()
                    for (r in req.resources) {
                        if (r == PermissionRequest.RESOURCE_VIDEO_CAPTURE) need += Manifest.permission.CAMERA
                        if (r == PermissionRequest.RESOURCE_AUDIO_CAPTURE) need += Manifest.permission.RECORD_AUDIO
                    }
                    val missing = need.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
                    if (missing.isEmpty()) { runOnUiThread { req.grant(req.resources) } }
                    else { pending = req; requestPermissions(missing.toTypedArray(), 7) }
                }
                override fun onPermissionRequestCanceled(req: PermissionRequest) {
                    if (pending === req) pending = null
                }
            }
        }
        setContentView(PakerEdge.wrap(this, web), ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        window.statusBarColor = Color.parseColor("#0B101B")
        window.decorView.systemUiVisibility = 0
        web.loadUrl("https://appassets.androidplatform.net/index.html")
        PakerWersja.check(this, "hardcheck")
    }

    private var gone = false
    /** Okno od nowa: od razu, gdy je widać, a w tle dopiero po powrocie. */
    private fun revive() {
        if (!gone || isFinishing || isDestroyed) return
        gone = false; val now = android.os.SystemClock.elapsedRealtime(); val again = now - goneAt < 10_000; goneAt = now
        if (again) finish() else recreate() // pada raz za razem: nie kręcimy się w kółko
    }
    private var shown = false
    override fun onStart() { super.onStart(); shown = true; if (gone) window.decorView.post { revive() } }
    override fun onStop() { shown = false; super.onStop() }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, res: IntArray) {
        super.onRequestPermissionsResult(code, perms, res)
        if (code != 7) return
        val req = pending ?: return
        pending = null
        if (supportedResources(req) && isLocalOrigin(Uri.parse(web.url ?: "")) && res.isNotEmpty() && res.all { it == PackageManager.PERMISSION_GRANTED }) req.grant(req.resources) else req.deny()
    }

    override fun onDestroy() {
        pending?.deny()
        pending = null
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else super.onBackPressed() }
}
