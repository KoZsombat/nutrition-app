package dev.kozsombat.nutrition;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Relays the native OAuth deep-link callback to the web app. */
@CapacitorPlugin(name = "NativeAuth")
public class NativeAuthPlugin extends Plugin {
    static final String AUTH_SCHEME = "dev.kozsombat.nutrition";
    static final String AUTH_HOST = "auth";

    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("https url is required");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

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
