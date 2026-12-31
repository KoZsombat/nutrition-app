package dev.kozsombat.nutrition;

import android.content.Context;
import android.content.pm.PackageInfo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Exposes the Android shell version so the web app can check for releases. */
@CapacitorPlugin(name = "NativeAppInfo")
public class NativeAppInfoPlugin extends Plugin {
    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("version", info.versionName != null ? info.versionName : "");
            result.put(
                    "build",
                    android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P
                            ? Long.toString(info.getLongVersionCode())
                            : Integer.toString(info.versionCode));
            result.put("platform", "android");
            call.resolve(result);
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Could not read app version", e);
        }
    }
}
