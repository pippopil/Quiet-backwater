package __APP_ID__;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile long pendingDownloadId = -1L;
    private BroadcastReceiver apkDownloadReceiver;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            tts = new TextToSpeech(getApplicationContext(), this);
            tts.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build());
        } catch (Throwable ignored) {}
        registerApkDownloadReceiver();
        attachJsBridges();
    }

    @Override
    public void onStart() {
        super.onStart();
        attachJsBridges();
    }

    private void attachJsBridges() {
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView wv = this.bridge.getWebView();
                wv.addJavascriptInterface(new NativeTtsBridge(), "AndroidNativeTTS");
                wv.addJavascriptInterface(new NativeAppUpdaterBridge(), "AndroidAppUpdater");
            }
        } catch (Throwable ignored) {}
    }

    private void registerApkDownloadReceiver() {
        if (apkDownloadReceiver != null) return;
        apkDownloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                if (id != -1L && id == pendingDownloadId) {
                    pendingDownloadId = -1L;
                    launchApkInstaller(id);
                }
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(apkDownloadReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(apkDownloadReceiver, filter);
            }
        } catch (Throwable ignored) {}
    }

    private void launchApkInstaller(long downloadId) {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) return;
            Uri apkUri = dm.getUriForDownloadedFile(downloadId);
            if (apkUri == null) return;
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(installIntent);
        } catch (Throwable ignored) {}
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS && tts != null) {
            int langRes = tts.setLanguage(new Locale("ru", "RU"));
            if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts.setLanguage(Locale.getDefault());
            }
            tts.setPitch(0.76f);
            tts.setSpeechRate(0.90f);
            ttsReady = true;
        }
    }

    @Override
    public void onDestroy() {
        if (apkDownloadReceiver != null) {
            try { unregisterReceiver(apkDownloadReceiver); } catch (Throwable ignored) {}
            apkDownloadReceiver = null;
        }
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Throwable ignored) {}
            tts = null;
        }
        super.onDestroy();
    }

    public class NativeAppUpdaterBridge {
        @JavascriptInterface
        public String getInstalledVersion() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long vc = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode;
                String vn = pi.versionName != null ? pi.versionName.replace("\"", "") : "";
                String pn = getPackageName().replace("\"", "");
                return "{\"versionName\":\"" + vn + "\",\"versionCode\":" + vc + ",\"packageName\":\"" + pn + "\"}";
            } catch (Throwable e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean canInstallPackages() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    return getPackageManager().canRequestPackageInstalls();
                } catch (Throwable e) {
                    return true;
                }
            }
            return true;
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                    );
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Throwable ignored) {}
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null || !url.startsWith("https://")) return false;
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Throwable e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(String url, String filename) {
            if (url == null || !url.startsWith("https://")) return false;
            try {
                String safeName = (filename == null || filename.trim().isEmpty())
                    ? "Tikhaya-Zavod-3D-update.apk"
                    : filename.replaceAll("[^A-Za-z0-9._-]", "_");
                if (!safeName.toLowerCase(Locale.ROOT).endsWith(".apk")) safeName += ".apk";
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setTitle("Тихая Заводь 3D — обновление");
                req.setDescription(safeName);
                req.setMimeType("application/vnd.android.package-archive");
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName);
                req.setAllowedOverMetered(true);
                req.setAllowedOverRoaming(true);
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm == null) return openExternalUrl(url);
                pendingDownloadId = dm.enqueue(req);
                return true;
            } catch (Throwable e) {
                return openExternalUrl(url);
            }
        }
    }

    public class NativeTtsBridge {
        @JavascriptInterface
        public boolean isReady() {
            return ttsReady && tts != null;
        }

        @JavascriptInterface
        public void stop() {
            if (tts != null) {
                try { tts.stop(); } catch (Throwable ignored) {}
            }
        }

        @JavascriptInterface
        public void speak(String text, double pitch, double rate, double volume, boolean interrupt) {
            if (tts == null || text == null || text.trim().isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    if (tts == null || !ttsReady) return;
                    tts.setPitch((float) Math.max(0.5, Math.min(1.4, pitch)));
                    tts.setSpeechRate((float) Math.max(0.6, Math.min(1.4, rate)));
                    Bundle params = new Bundle();
                    params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, (float) Math.max(0.1, Math.min(1.0, volume)));
                    int queueMode = interrupt ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    tts.speak(text, queueMode, params, "tz_" + System.currentTimeMillis());
                } catch (Throwable ignored) {}
            });
        }
    }
}
