package com.alaan.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Config")
public class ConfigPlugin extends Plugin {

    @PluginMethod
    public void getFirebaseConfig(PluginCall call) {
        JSObject ret = new JSObject();
        // These are the "sanitized" keys moved to the native layer
        ret.put("apiKey", "AIzaSyA7U8J1tIFTUhYrovGAK7L1N_c4D-rLb3M");
        ret.put("appId", "1:364694898473:web:3e58fba00d1efd85cf5938");
        ret.put("projectId", "gen-lang-client-0802635279");
        ret.put("authDomain", "gen-lang-client-0802635279.firebaseapp.com");
        ret.put("firestoreDatabaseId", "ai-studio-4e38dbf3-dd1a-4265-99d8-bebc6a6eefa9");
        ret.put("storageBucket", "gen-lang-client-0802635279.firebasestorage.app");
        ret.put("messagingSenderId", "364694898473");
        call.resolve(ret);
    }
}
