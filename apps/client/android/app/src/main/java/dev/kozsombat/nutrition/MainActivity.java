package dev.kozsombat.nutrition;

import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeWidgetsPlugin.class);
        registerPlugin(NativeAuthPlugin.class);
        registerPlugin(NativeAppInfoPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        CookieManager.getInstance().setAcceptThirdPartyCookies(getBridge().getWebView(), true);
    }

    // Android WebView syncs cookies to disk on a background timer, so a session
    // cookie set by sign-in can be lost if the app is closed before the timer
    // fires. Flush on backgrounding/destroy so the session survives relaunch.
    private void flushCookies() {
        CookieManager.getInstance().flush();
    }

    @Override
    public void onPause() {
        super.onPause();
        flushCookies();
    }

    @Override
    public void onStop() {
        super.onStop();
        flushCookies();
    }

    @Override
    public void onDestroy() {
        flushCookies();
        super.onDestroy();
    }
}
