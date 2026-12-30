package com.elioground.until80;

import android.Manifest;
import android.app.Activity;
import android.car.Car;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Objects;

/** 웹의 넓은 화면을 그대로 띄우고, 답변 원문은 위에 겹친 창으로 연다. 닫으면 보던 화면이 그대로다. */
public final class MainActivity extends Activity {
    private WebView home;
    private LinearLayout sheet;
    private WebView page;
    private Uri homeUri;
    private CarFeed feed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        homeUri = Uri.parse(getString(R.string.home_url));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(11, 13, 14));
        root.setFitsSystemWindows(true);

        home = web();
        home.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (ours(r.getUrl())) return false;
                openPage(r.getUrl());
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                feed.resend();
            }
        });
        home.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback done) {
                done.invoke(origin, ours(Uri.parse(origin)) && granted(Manifest.permission.ACCESS_FINE_LOCATION), false);
            }
        });
        root.addView(home);

        TextView back = new TextView(this);
        back.setText("돌아가기");
        back.setTextSize(26);
        back.setTextColor(Color.rgb(11, 13, 14));
        back.setBackgroundColor(Color.WHITE);
        back.setGravity(Gravity.CENTER);
        back.setOnClickListener(v -> closePage());
        sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackgroundColor(Color.WHITE);
        sheet.setVisibility(View.GONE);
        sheet.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(76)));
        root.addView(sheet);
        setContentView(root);

        feed = new CarFeed(json -> home.evaluateJavascript("window.until80Car&&window.until80Car(" + json + ")", null));
        requestPermissions(new String[] {Car.PERMISSION_ENERGY, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
        home.loadUrl(homeUri.toString());
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        feed.stop();
        feed.start(this);
    }

    private WebView web() {
        WebView w = new WebView(this);
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setDomStorageEnabled(true);
        w.getSettings().setAllowFileAccess(false);
        w.setBackgroundColor(Color.rgb(11, 13, 14));
        return w;
    }

    private boolean ours(Uri u) {
        return Objects.equals(u.getScheme(), homeUri.getScheme()) && Objects.equals(u.getAuthority(), homeUri.getAuthority());
    }

    private boolean granted(String p) {
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void openPage(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        closePage();
        page = web();
        page.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !"https".equals(r.getUrl().getScheme());
            }
        });
        sheet.addView(page, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        sheet.setVisibility(View.VISIBLE);
        page.loadUrl(u.toString());
    }

    private void closePage() {
        sheet.setVisibility(View.GONE);
        if (page == null) return;
        sheet.removeView(page);
        page.destroy();
        page = null;
    }

    @Override
    public void onBackPressed() {
        if (page != null && page.canGoBack()) page.goBack();
        else if (page != null) closePage();
        else if (home.canGoBack()) home.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        feed.stop();
        closePage();
        home.destroy();
        super.onDestroy();
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }
}
