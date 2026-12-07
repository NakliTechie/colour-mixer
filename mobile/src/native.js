// Native glue for the packaged Colour Mixer app.
//
// The web app is not modified for the app's sake. Everything here works by
// intercepting what the web app already does, because four of its actions do
// nothing inside a native web view:
//
//   window.print()        a no-op in a web view; sent to the system print
//                         sheet instead (AirPrint, Android printing)
//   <a download>          saves nothing; the recipe card goes to the share
//                         sheet and the photo library
//   the share-link QR     fetched from api.qrserver.com, which a fully
//                         offline app cannot reach; generated locally
//   links to other sites  would replace the app with a web page and leave no
//                         way back; opened in the system browser
//
// The one seam the web app does provide is MixerCore.loadPhoto, used to feed
// it a photo from the system picker or the camera.
//
// Share links already point at the public site, because Capacitor serves the
// bundled files from the mixer.naklitechie.com origin (see capacitor.config
// server.hostname), so location.origin is already the real address.

(function () {
  "use strict";

  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;

  const plugins = Cap.Plugins || {};
  const { Share, Haptics, StatusBar, Filesystem, Camera, Browser, Clipboard, CMPrint } = plugins;
  const platform = Cap.getPlatform();

  document.documentElement.classList.add("is-native", "is-native-" + platform);

  // The app's own pages are served from the real hostname, but over an
  // internal scheme (capacitor:// on iOS), so a link built from
  // location.origin cannot be opened by whoever receives it. Swap the scheme
  // for https, which is the same page on the live site.
  const HOST = "mixer.naklitechie.com";
  function publicUrl(url) {
    return String(url).replace(/^[a-z-]+:\/\//i, "https://");
  }
  function isOwnUrl(url) {
    return typeof url === "string" && url.includes(HOST);
  }

  function toast(message) {
    const core = window.MixerCore;
    if (core && core.toast) core.toast(message);
  }

  function tap(style) {
    if (!Haptics) return;
    Haptics.impact({ style: style || "LIGHT" }).catch(() => {});
  }

  // ——— Status bar ———
  if (StatusBar) {
    StatusBar.setStyle({ style: "LIGHT" }).catch(() => {});
    if (platform === "android") {
      StatusBar.setBackgroundColor({ color: "#2c3e50" }).catch(() => {});
      StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    }
  }

  // ——— Share links leave the app as real web addresses ———
  if (navigator.share) {
    const nativeShare = navigator.share.bind(navigator);
    navigator.share = function (data) {
      if (data && isOwnUrl(data.url)) {
        return nativeShare(Object.assign({}, data, { url: publicUrl(data.url) }));
      }
      return nativeShare(data);
    };
  }

  // The web view refuses the clipboard API, so the web app's "copied" path
  // fails silently. Route it through the native clipboard instead.
  if (Clipboard) {
    const writeText = (text) => Clipboard.write({ string: publicUrl(text) });
    if (navigator.clipboard) {
      navigator.clipboard.writeText = writeText;
    } else {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
    }
  }

  // ——— Printing ———
  // The web app renders the chart into #print-chart-root, sets the
  // printing-chart class, calls print, and clears both half a second later.
  // Two things about a native web view make that not enough:
  //
  //   it prints the page as drawn on screen, so the stylesheet's @media print
  //   rules never apply and the printer would get the app's own screen;
  //
  //   it reads the live page for as long as the print sheet is open, so the
  //   half-second cleanup would empty the preview under the painter's hands.
  //
  // So the glue copies the print rules into an active stylesheet, keeps the
  // chart in place while the sheet is open, and puts the page back afterwards.
  const PRINT_STYLE_ID = "native-print-rules";

  function printRulesCss() {
    const rules = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let sheetRules;
      try {
        sheetRules = sheet.cssRules;
      } catch {
        continue; // A stylesheet this page may not read.
      }
      for (const rule of Array.from(sheetRules || [])) {
        const media = rule.media && rule.media.mediaText;
        if (media && media.includes("print")) {
          for (const inner of Array.from(rule.cssRules || [])) rules.push(inner.cssText);
        }
      }
    }
    // The print rules only hide the rest of the app, which leaves its full
    // height behind as blank pages. On paper the chart should stand alone.
    rules.push("body.printing-chart > *:not(.print-chart-root){display:none!important}");
    rules.push(
      "body.printing-chart .print-chart-root{position:static!important;width:auto!important}"
    );
    rules.push("body.printing-chart{height:auto!important;overflow:visible!important}");
    // iOS drops background colours when it prints a page, which would send a
    // colour chart to the printer as empty boxes.
    rules.push(
      "body.printing-chart,body.printing-chart *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}"
    );
    return rules.join("\n");
  }

  window.print = function () {
    if (!CMPrint) {
      toast("Printing is not available in this version");
      return;
    }

    const root = document.getElementById("print-chart-root");
    const chart = root ? root.innerHTML : "";
    const style = document.createElement("style");
    style.id = PRINT_STYLE_ID;
    style.textContent = printRulesCss();
    document.head.append(style);

    const hold = setInterval(() => {
      document.body.classList.add("printing-chart");
      if (root && root.innerHTML !== chart) root.innerHTML = chart;
    }, 100);

    const restore = () => {
      clearInterval(hold);
      style.remove();
      document.body.classList.remove("printing-chart");
      if (root) root.innerHTML = "";
    };

    // One frame, so the page is laid out as it will be printed before the
    // print sheet takes its first look at it.
    requestAnimationFrame(() => {
      CMPrint.printPage({ jobName: "Colour Mixer chart" })
        .then(restore)
        .catch(() => {
          restore();
          toast("Printing failed");
        });
    });
  };

  // ——— Saving an exported image ———
  // The web app exports the recipe card by clicking a generated anchor with a
  // download attribute. Catch that click and hand the image to the share
  // sheet, which carries "Save Image" on both platforms.
  const asBase64 = (dataUrl) => String(dataUrl).split(",")[1] || "";

  function saveImage(href, filename) {
    if (!Filesystem) {
      toast("Cannot save on this device");
      return;
    }

    const write = (base64) =>
      Filesystem.writeFile({ path: filename, data: base64, directory: "CACHE" })
        .then((written) => {
          tap("LIGHT");
          if (!Share) {
            toast("Recipe card saved");
            return null;
          }
          return Share.share({
            title: "Colour Mixer recipe card",
            files: [written.uri],
          });
        })
        .then((shared) => {
          if (shared !== null) toast("Recipe card shared");
        })
        .catch(() => toast("Could not save the recipe card"));

    if (href.startsWith("data:")) {
      write(asBase64(href));
      return;
    }
    // A blob: URL, which the Filesystem plugin cannot read directly.
    fetch(href)
      .then((response) => response.blob())
      .then(
        (blob) =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.addEventListener("load", () => resolve(asBase64(reader.result)));
            reader.addEventListener("error", reject);
            reader.readAsDataURL(blob);
          })
      )
      .then(write)
      .catch(() => toast("Could not save the recipe card"));
  }

  // ——— The share-link QR, generated on the device ———
  // The web app points the QR image at a remote service. This app has no
  // network, so watch that image and replace the source with one generated
  // here from the same link.
  function wireOfflineQr() {
    const img = document.getElementById("share-qr-img");
    if (!img || typeof window.qrcode !== "function") return;
    const text = document.getElementById("share-url-text");

    const regenerate = () => {
      const src = img.getAttribute("src") || "";
      if (!src.startsWith("http")) return;
      const match = src.match(/[?&]data=([^&]+)/);
      const raw = match
        ? decodeURIComponent(match[1])
        : text && text.textContent;
      if (!raw) return;
      const url = publicUrl(raw);
      // Show the same address the QR encodes, not the internal one.
      if (text && isOwnUrl(text.textContent)) text.textContent = url;
      try {
        const qr = window.qrcode(0, "M");
        qr.addData(url);
        qr.make();
        const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        img.setAttribute(
          "src",
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
        );
      } catch {
        // A link too long for a QR; the link itself is still shown below it.
        img.hidden = true;
      }
    };

    new MutationObserver(regenerate).observe(img, {
      attributes: true,
      attributeFilter: ["src"],
    });
    regenerate();
  }

  // ——— Clicks the app has to take over ———
  function wireClicks() {
    document.addEventListener(
      "click",
      (event) => {
        const download = event.target.closest("a[download]");
        if (download && download.href) {
          event.preventDefault();
          saveImage(download.href, download.getAttribute("download") || "colour-mixer.png");
          return;
        }

        const link = event.target.closest('a[href^="http"]');
        if (link) {
          event.preventDefault();
          const url = link.href;
          if (Browser) {
            Browser.open({ url }).catch(() => window.open(url, "_system"));
          } else {
            window.open(url, "_system");
          }
          return;
        }

        if (event.target.closest(".swatch-btn, .mode-btn, .ladder-step, .tab, .seg-btn")) {
          tap("LIGHT");
        }
      },
      true
    );
  }

  // ——— Photo picker and camera for photo match ———
  function wirePhotoButtons() {
    const input = document.getElementById("photo-input");
    if (!input || !Camera) return;
    const label = input.closest("label");
    if (!label) return;

    const row = document.createElement("div");
    row.className = "native-photo-row";

    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "btn btn-secondary";
    pick.textContent = "Choose photo";

    const shoot = document.createElement("button");
    shoot.type = "button";
    shoot.className = "btn btn-secondary";
    shoot.textContent = "Take photo";

    row.append(pick, shoot);
    label.replaceWith(row);

    function load(source) {
      Camera.getPhoto({
        source: source,
        resultType: "dataUrl",
        quality: 90,
        correctOrientation: true,
        allowEditing: false,
      })
        .then((photo) => {
          const core = window.MixerCore;
          if (photo && photo.dataUrl && core && core.loadPhoto) {
            core.loadPhoto(photo.dataUrl);
            tap("LIGHT");
          }
        })
        .catch(() => {
          // A cancelled picker is the common case and needs no message.
        });
    }

    pick.addEventListener("click", () => load("PHOTOS"));
    shoot.addEventListener("click", () => load("CAMERA"));
  }

  function start() {
    wirePhotoButtons();
    wireOfflineQr();
    wireClicks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
