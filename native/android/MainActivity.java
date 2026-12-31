package io.github.nilesthump.foundrytide;

import android.app.Activity;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
    private static final String START = "file:///android_asset/index.html";
    private WebView game;
    private boolean paused;
    private boolean backPending;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout stage = new FrameLayout(this);
        game = new WebView(this);
        game.setBackgroundColor(0xff12364a);
        stage.addView(game, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            stage.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets window) {
                    int types = WindowInsets.Type.displayCutout()
                            | WindowInsets.Type.systemBars() | WindowInsets.Type.ime();
                    Insets safe = window.getInsets(types);
                    v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        setContentView(stage);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // Android still allows the APK's android_asset directory with file access off.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setMediaPlaybackRequiresUserGesture(true);
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !START.equals(request.getUrl().toString());
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                        @Override
                        public void onBackInvoked() {
                            requestBack();
                        }
                    });
        }
        game.loadUrl(START);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    // On Android 8–12 the framework still dispatches onBackPressed.
    @Override
    public void onBackPressed() {
        requestBack();
    }

    private void requestBack() {
        if (paused || backPending || isFinishing() || isDestroyed()) return;
        backPending = true;
        // Web handles one layer, such as a modal or construction tool. With
        // nothing to close, leave through onPause so the current game is saved.
        game.evaluateJavascript(
                "typeof window.ftBack==='function' && window.ftBack()===true",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String handled) {
                        backPending = false;
                        if (!"true".equals(handled) && !paused && !isDestroyed() && !isFinishing()) {
                            moveTaskToBack(true);
                        }
                    }
                });
    }

    @Override
    protected void onPause() {
        paused = true;
        game.evaluateJavascript("window.dispatchEvent(new Event('ft-pause'))", null);
        game.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        game.onResume();
        if (paused) {
            paused = false;
            game.evaluateJavascript("window.dispatchEvent(new Event('ft-resume'))", null);
        }
    }

    @Override
    protected void onDestroy() {
        ((FrameLayout) game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
