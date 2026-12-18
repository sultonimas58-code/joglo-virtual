package com.joglo.virtual

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * JOGLO Virtual Android shell.
 *
 * This first version hosts the existing JOGLO VPS web application.
 * The VPS remains responsible for authentication, user limits and account data.
 * Do not put Manus/Muse passwords or VPN credentials in this APK.
 */
class MainActivity : Activity() {
    private val navy = Color.rgb(11, 16, 32)
    private val panel = Color.rgb(21, 29, 50)
    private val gold = Color.rgb(214, 179, 106)
    private lateinit var root: LinearLayout
    private var webView: WebView? = null
    private var serverUrl = "http://191.222.39.13/"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        serverUrl = getPreferences(MODE_PRIVATE).getString("server_url", serverUrl) ?: serverUrl
        showHome()
    }

    private fun baseColumn(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(navy)
        setPadding(18, 18, 18, 18)
    }

    private fun label(text: String, size: Float = 15f): TextView =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(Color.rgb(244, 240, 230))
            setPadding(4, 8, 4, 8)
        }

    private fun button(text: String, action: () -> Unit): Button =
        Button(this).apply {
            this.text = text
            setTextColor(Color.BLACK)
            setBackgroundColor(gold)
            setOnClickListener { action() }
        }

    private fun showHome() {
        webView?.destroy()
        webView = null
        root = baseColumn()
        root.addView(label("JOGLO VIRTUAL", 25f))
        root.addView(label("Android Service · Terhubung ke VPS"))
        root.addView(label("Server JOGLO"))
        val urlInput = EditText(this).apply {
            setText(serverUrl)
            setSingleLine(true)
            setTextColor(Color.WHITE)
            setHintTextColor(Color.LTGRAY)
            setHint("https://alamat-server-joglo")
            setBackgroundColor(panel)
        }
        root.addView(urlInput)
        root.addView(button("SIMPAN SERVER & BUKA") {
            val candidate = urlInput.text.toString().trim().trimEnd('/') + "/"
            if (!candidate.startsWith("https://") && !candidate.startsWith("http://")) {
                Toast.makeText(this, "Masukkan alamat server yang valid", Toast.LENGTH_SHORT).show()
            } else {
                serverUrl = candidate
                getPreferences(MODE_PRIVATE).edit().putString("server_url", serverUrl).apply()
                openServer()
            }
        })
        root.addView(label("JOGLO menyediakan aplikasi, toolbar, multiuser, dan akses VPN. Manus/Muse menggunakan akun milik masing-masing pengguna."))
        root.addView(label("Batas layanan ditetapkan oleh VPS: maksimal 10 pengguna dan 3 profil per pengguna.", 13f))
        setContentView(root)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun openServer() {
        root = baseColumn()
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        toolbar.addView(button("←") { if (webView?.canGoBack() == true) webView?.goBack() else showHome() })
        toolbar.addView(button("↻") { webView?.reload() })
        toolbar.addView(button("VPN / HOME") { showHome() })
        root.addView(toolbar)

        val browser = WebView(this)
        webView = browser
        browser.settings.javaScriptEnabled = true
        browser.settings.domStorageEnabled = true
        browser.settings.loadsImagesAutomatically = true
        browser.settings.javaScriptCanOpenWindowsAutomatically = false
        browser.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                return false // keep website navigation inside the application
            }
        }
        browser.webChromeClient = WebChromeClient()
        root.addView(browser, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        setContentView(root)
        browser.loadUrl(serverUrl)
    }

    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        val current = webView
        if (current?.canGoBack() == true) current.goBack() else showHome()
    }

    override fun onDestroy() {
        webView?.apply {
            stopLoading()
            loadUrl("about:blank")
            removeAllViews()
            destroy()
        }
        webView = null
        super.onDestroy()
    }
}
