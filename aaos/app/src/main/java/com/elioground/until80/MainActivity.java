package com.elioground.until80;

import android.Manifest;
import android.app.Activity;
import android.car.Car;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.util.Objects;

/** 웹의 넓은 화면을 그대로 띄우고, 답변 원문은 위에 겹친 창으로 연다. 닫으면 보던 화면이 그대로다. */
public final class MainActivity extends Activity {
    private WebView home;
    private LinearLayout sheet;
    private WebView page;
    private FrameLayout body;
    private LinearLayout loading;
    private ProgressBar spin;
    private TextView note;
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
        // 웹이 차 안에서 열린 것을 알고 차에 맞는 화면을 보인다
        home.getSettings().setUserAgentString(home.getSettings().getUserAgentString() + " until80-aaos");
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
        back.setTextColor(Color.WHITE);
        back.setBackgroundColor(Color.rgb(11, 13, 14));
        back.setGravity(Gravity.CENTER);
        back.setOnClickListener(v -> closePage());
        sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackgroundColor(Color.WHITE);
        sheet.setVisibility(View.GONE);
        sheet.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(76)));
        body = new FrameLayout(this);
        sheet.addView(body, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        loading = new LinearLayout(this);
        loading.setOrientation(LinearLayout.VERTICAL);
        loading.setGravity(Gravity.CENTER);
        loading.setBackgroundColor(Color.rgb(11, 13, 14));
        spin = new ProgressBar(this);
        spin.setIndeterminateTintList(ColorStateList.valueOf(Color.rgb(143, 240, 164)));
        loading.addView(spin, new LinearLayout.LayoutParams(dp(64), dp(64)));
        note = new TextView(this);
        note.setTextSize(24);
        note.setTextColor(Color.WHITE);
        note.setGravity(Gravity.CENTER);
        note.setPadding(0, dp(20), 0, 0);
        loading.addView(note);
        body.addView(loading);
        root.addView(sheet);
        setContentView(root);

        feed = new CarFeed(json -> home.evaluateJavascript("window.until80Car&&window.until80Car(" + json + ")", null));
        requestPermissions(new String[] {Car.PERMISSION_ENERGY, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
        // 배포한 웹이 바로 보이게, 켤 때마다 저장해 둔 웹을 버리고 첫 화면은 서버에 다시 묻는다
        home.clearCache(true);
        home.loadUrl(homeUri.toString(), java.util.Collections.singletonMap("Cache-Control", "no-cache"));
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
            private boolean failed;

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !"https".equals(r.getUrl().getScheme());
            }

            @Override
            public void onPageCommitVisible(WebView v, String url) {
                if (!failed) loading.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                failed = true;
                spin.setVisibility(View.GONE);
                note.setText("GenRank.com을 열지 못했어요\n연결을 확인하고 다시 눌러 주세요");
                loading.setVisibility(View.VISIBLE);
            }
        });
        body.addView(page, 0);
        spin.setVisibility(View.VISIBLE);
        note.setText("GenRank.com을 여는 중이에요");
        loading.setVisibility(View.VISIBLE);
        sheet.setVisibility(View.VISIBLE);
        page.loadUrl(u.toString());
    }

    private void closePage() {
        sheet.setVisibility(View.GONE);
        if (page == null) return;
        body.removeView(page);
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
