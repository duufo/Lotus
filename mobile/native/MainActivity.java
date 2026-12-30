package com.lotuscloud.app;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle saved) {
        registerPlugin(LotusAudio.class);
        super.onCreate(saved);
        bridge.getWebView().setVerticalScrollBarEnabled(false);
        bridge.getWebView().setHorizontalScrollBarEnabled(false);
        bridge.getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(getWindow(),false);
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            android.view.WindowManager.LayoutParams layout=getWindow().getAttributes();
            layout.layoutInDisplayCutoutMode=android.os.Build.VERSION.SDK_INT>=30
                ? android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(layout);
        }
        if(android.os.Build.VERSION.SDK_INT>=29){
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        getWindow().setStatusBarColor(android.graphics.Color.TRANSPARENT);
        getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
        android.webkit.WebView web=bridge.getWebView();
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(web,(v,insets)->{
            // The dock follows visible bars. Keep the larger gesture reserve for other screens.
            androidx.core.graphics.Insets navigation=insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.navigationBars());
            int dockBottom=Math.max(navigation.bottom,
                insets.getInsetsIgnoringVisibility(androidx.core.view.WindowInsetsCompat.Type.displayCutout()).bottom);
            LotusAudio.updateCutout(androidx.core.graphics.Insets.max(
                navigation,
                insets.getInsetsIgnoringVisibility(androidx.core.view.WindowInsetsCompat.Type.displayCutout()
                | androidx.core.view.WindowInsetsCompat.Type.statusBars()
                | androidx.core.view.WindowInsetsCompat.Type.mandatorySystemGestures())),dockBottom);
            return insets;
        });
        androidx.core.view.ViewCompat.requestApplyInsets(web);
        fullscreen();
    }

    private void fullscreen(){
        androidx.core.view.WindowInsetsControllerCompat bars =
            androidx.core.view.WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars());
    }

    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused) fullscreen();
    }
}