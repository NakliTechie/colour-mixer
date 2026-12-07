import Capacitor
import UIKit
import WebKit

/// Sends the page as it currently stands to the system print sheet, so a
/// painter can put a mixing chart or a deck sheet on paper over AirPrint.
///
/// A web view ignores `window.print()`, so the web app routes its three print
/// buttons through this plugin instead. The caller has already rendered the
/// chart into the page and set the `printing-chart` class, so the print
/// formatter the web view hands back is the chart itself, laid out by the
/// app's own `@media print` rules.
@objc(CMPrintPlugin)
public class CMPrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CMPrintPlugin"
    public let jsName = "CMPrint"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "printPage", returnType: CAPPluginReturnPromise)
    ]

    @objc func printPage(_ call: CAPPluginCall) {
        let jobName = call.getString("jobName") ?? "Colour Mixer"

        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.webView else {
                call.reject("No web view to print")
                return
            }

            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = jobName
            // Charts are wide grids, so landscape is the sane default.
            info.orientation = .landscape

            let controller = UIPrintInteractionController.shared
            controller.printInfo = info
            controller.showsNumberOfCopies = true
            controller.printFormatter = webView.viewPrintFormatter()

            controller.present(animated: true) { _, completed, error in
                if let error = error {
                    call.reject("Printing failed: \(error.localizedDescription)")
                } else {
                    call.resolve(["completed": completed])
                }
            }
        }
    }
}
