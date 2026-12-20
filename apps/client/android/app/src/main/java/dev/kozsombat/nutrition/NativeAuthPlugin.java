package dev.kozsombat.nutrition;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Relays the native OAuth deep-link callback to the web app. */
@CapacitorPlugin(name = "NativeAuth")
public class NativeAuthPlugin extends Plugin {
    static final String AUTH_SCHEME = "dev.kozsombat.nutrition";
    static final String AUTH_HOST = "auth";

    @Override
    protected void handleOnNewIntent(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !AUTH_SCHEME.equals(data.getScheme()) || !AUTH_HOST.equals(data.getHost())) {
            return;
        }
        // Retain until consumed so a cold-start callback is not lost while the
        // web app is still booting.
        JSObject event = new JSObject();
        event.put("url", data.toString());
        notifyListeners("authCallback", event, true);
    }
}
