package de.quellfeed;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Collections;

/**
 * Opens a page behind the app and runs a script in it and in all of its frames: the question
 * about cookies often sits in a frame from another address, which no page can reach into.
 * What it is used for is in acceptConsent.js. The cookies are the ones the app itself uses.
 */
@CapacitorPlugin(name = "Consent")
public class ConsentPlugin extends Plugin {

    private WebView page;

    @SuppressLint("SetJavaScriptEnabled")
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        String script = call.getString("script");
        if (url == null || script == null || !isWeb(Uri.parse(url))) {
            call.reject("invalid_url");
            return;
        }

        getActivity().runOnUiThread(() -> {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                call.reject("unsupported");
                return;
            }
            closePage();
            WebView app = getBridge().getWebView();
            page = new WebView(getActivity());
            page.getSettings().setJavaScriptEnabled(true);
            page.getSettings().setDomStorageEnabled(true);
            page.getSettings().setAllowFileAccess(false);
            page.setFocusable(false);
            page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            page.setWebViewClient(new StayInside());
            CookieManager.getInstance().setAcceptThirdPartyCookies(page, true);
            WebViewCompat.addDocumentStartJavaScript(page, script, Collections.singleton("*"));
            // As large as the app and behind it, so that the page lays itself out as usual.
            ((ViewGroup) app.getParent()).addView(page, 0, new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            page.loadUrl(url);
            call.resolve();
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            closePage();
            CookieManager.getInstance().flush();
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        closePage();
    }

    private void closePage() {
        if (page == null) return;
        WebView closing = page;
        page = null;
        if (closing.getParent() != null) ((ViewGroup) closing.getParent()).removeView(closing);
        closing.destroy();
    }

    private static boolean isWeb(Uri uri) {
        return "https".equals(uri.getScheme()) || "http".equals(uri.getScheme());
    }

    private class StayInside extends WebViewClient {

        /** No page behind the app may open another app. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !isWeb(request.getUrl());
        }

        /** Without this, a crash of the page would take the app with it. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == page) closePage();
            return true;
        }
    }
}
