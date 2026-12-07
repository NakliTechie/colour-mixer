package com.naklitechie.colourmixer;

import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Sends the page as it currently stands to the Android print service, so a
 * painter can put a mixing chart or a deck sheet on paper.
 *
 * A web view ignores window.print(), so the web app routes its three print
 * buttons through this plugin instead. The caller has already rendered the
 * chart into the page, so what the print adapter captures is the chart,
 * laid out by the app's own print stylesheet.
 */
@CapacitorPlugin(name = "CMPrint")
public class CMPrintPlugin extends Plugin {

    @PluginMethod
    public void printPage(PluginCall call) {
        final String jobName = call.getString("jobName", "Colour Mixer");

        getActivity()
            .runOnUiThread(
                () -> {
                    try {
                        WebView webView = getBridge().getWebView();
                        if (webView == null) {
                            call.reject("No web view to print");
                            return;
                        }

                        PrintManager printManager = (PrintManager) getContext()
                            .getSystemService(Context.PRINT_SERVICE);
                        if (printManager == null) {
                            call.reject("Printing is not available on this device");
                            return;
                        }

                        // The print service renders the live page while its
                        // dialog is open, and the web app clears the chart half
                        // a second after it asks to print. The JavaScript side
                        // holds the chart in place until this call answers, so
                        // the answer waits for the dialog to be done with the
                        // page: that is this adapter's onFinish.
                        PrintDocumentAdapter page = webView.createPrintDocumentAdapter(jobName);
                        PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                            @Override
                            public void onStart() {
                                page.onStart();
                            }

                            @Override
                            public void onLayout(
                                PrintAttributes oldAttributes,
                                PrintAttributes newAttributes,
                                CancellationSignal cancellationSignal,
                                LayoutResultCallback callback,
                                Bundle extras
                            ) {
                                page.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
                            }

                            @Override
                            public void onWrite(
                                PageRange[] pages,
                                ParcelFileDescriptor destination,
                                CancellationSignal cancellationSignal,
                                WriteResultCallback callback
                            ) {
                                page.onWrite(pages, destination, cancellationSignal, callback);
                            }

                            @Override
                            public void onFinish() {
                                page.onFinish();
                                call.resolve();
                            }
                        };

                        // Charts are wide grids, so landscape is the sane default.
                        PrintAttributes attributes = new PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.UNKNOWN_LANDSCAPE)
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .build();

                        printManager.print(jobName, adapter, attributes);
                    } catch (Exception error) {
                        call.reject("Printing failed: " + error.getMessage(), error);
                    }
                }
            );
    }
}
