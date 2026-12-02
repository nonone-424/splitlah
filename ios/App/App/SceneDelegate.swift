import UIKit
import Capacitor
import Vision
import AVFoundation
import CoreImage
import WebKit
import Photos

/// Reads the printed text on a receipt with the on-device Vision framework.
/// Everything stays on the phone: no network, no API key.
@objc(ReceiptOcrPlugin)
public class ReceiptOcrPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ReceiptOcrPlugin"
    public let jsName = "ReceiptOcr"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readQr", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanQr", returnType: CAPPluginReturnPromise)
    ]

    private func imageFromCall(_ call: CAPPluginCall) -> UIImage? {
        guard let url = call.getString("dataUrl"), let comma = url.firstIndex(of: ","),
              let data = Data(base64Encoded: String(url[url.index(after: comma)...])) else { return nil }
        return UIImage(data: data)
    }

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let image = imageFromCall(call) else { call.reject("Invalid image"); return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else { call.reject("Photo access denied"); return }
            PHPhotoLibrary.shared().performChanges({ PHAssetChangeRequest.creationRequestForAsset(from: image) }) { success, error in
                if success { call.resolve() } else { call.reject("Could not save image", nil, error) }
            }
        }
    }

    @objc func readQr(_ call: CAPPluginCall) {
        guard let image = imageFromCall(call)?.cgImage else { call.reject("Invalid image"); return }
        DispatchQueue.global(qos: .userInitiated).async {
            let request = VNDetectBarcodesRequest()
            request.symbologies = [.qr]
            do {
                try VNImageRequestHandler(cgImage: image).perform([request])
                guard let payload = request.results?.first?.payloadStringValue else { call.reject("No QR found"); return }
                call.resolve(["value": payload])
            } catch { call.reject("Could not read QR", nil, error) }
        }
    }

    /// Live in-app QR scanner: styled camera overlay instead of the system camera.
    @objc func scanQr(_ call: CAPPluginCall) {
        guard AVCaptureDevice.default(for: .video) != nil else {
            call.reject("No camera on this device"); return
        }
        DispatchQueue.main.async {
            let scanner = QRScannerViewController(call: call)
            self.bridge?.viewController?.present(scanner, animated: true)
        }
    }

    private static let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    /// Thermal receipts are low contrast and small; upscale, grey out the paper
    /// tint and lift the contrast before Vision sees them.
    static func enhance(_ cgImage: CGImage) -> CGImage? {
        var image = CIImage(cgImage: cgImage)
        let targetWidth: CGFloat = 1800
        let scale = max(1, targetWidth / image.extent.width)
        if scale > 1 {
            image = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        }
        let controls = CIFilter(name: "CIColorControls", parameters: [
            kCIInputImageKey: image,
            kCIInputSaturationKey: 0,
            kCIInputContrastKey: 1.3,
            kCIInputBrightnessKey: 0.02
        ])?.outputImage ?? image
        let sharpened = CIFilter(name: "CISharpenLuminance", parameters: [
            kCIInputImageKey: controls,
            kCIInputSharpnessKey: 0.4
        ])?.outputImage ?? controls
        return ciContext.createCGImage(sharpened, from: sharpened.extent)
    }

    @objc func recognize(_ call: CAPPluginCall) {
        guard let dataUrl = call.getString("dataUrl"),
              let comma = dataUrl.firstIndex(of: ","),
              let data = Data(base64Encoded: String(dataUrl[dataUrl.index(after: comma)...])),
              let image = UIImage(data: data),
              let cgImage = image.cgImage else {
            call.reject("Could not read that photo")
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            // Small thermal print is often missed at the default floor.
            request.minimumTextHeight = 0.006
            // Chinese receipts are common here, so ask Vision for them as well.
            request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US", "ms-MY"]
            let prepared = ReceiptOcrPlugin.enhance(cgImage) ?? cgImage
            let handler = VNImageRequestHandler(cgImage: prepared, options: [:])
            do {
                try handler.perform([request])
                let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
                    guard let candidate = observation.topCandidates(1).first else { return nil }
                    let box = observation.boundingBox
                    return [
                        "text": candidate.string,
                        "confidence": Double(candidate.confidence),
                        "x": Double(box.minX),
                        "y": Double(box.minY),
                        "w": Double(box.width),
                        "h": Double(box.height)
                    ]
                }
                DispatchQueue.main.async {
                    call.resolve(["lines": lines])
                }
            } catch {
                DispatchQueue.main.async {
                    call.reject("Text recognition failed", nil, error)
                }
            }
        }
    }
}

/// The bridge is created in code, so register the local plugin here instead of
/// shipping it as a separate npm package.
class ReceiptBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ReceiptOcrPlugin())
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = ReceiptBridgeViewController()
        window?.makeKeyAndVisible()

        openInvitation(connectionOptions.urlContexts.first?.url)
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        if openInvitation(URLContexts.first?.url) { return }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    @discardableResult
    private func openInvitation(_ url: URL?) -> Bool {
        guard let url, url.scheme == "tablesplit", url.host == "join",
              let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let code = parts.queryItems?.first(where: { $0.name == "room" })?.value,
              code.range(of: "^[A-F0-9]{8}$", options: .regularExpression) != nil,
              let fragment = parts.fragment,
              fragment.range(of: "^invite=[a-f0-9]{48}$", options: .regularExpression) != nil,
              let target = URL(string: "capacitor://localhost/?join=\(code)#\(fragment)"),
              let controller = window?.rootViewController as? ReceiptBridgeViewController else { return false }
        controller.loadViewIfNeeded()
        controller.webView?.load(URLRequest(url: target))
        return true
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// Full-screen live QR scanner styled for the app: dark viewfinder, animated
/// corner reticle, app-branded hint text. Resolves the plugin call with the
/// first QR payload that looks like an invitation link.
class QRScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let call: CAPPluginCall
    private let session = AVCaptureSession()
    private let previewLayer = AVCaptureVideoPreviewLayer()
    private var settled = false
    private var scanLine = UIView()
    private var reticleTimer: Timer?

    init(call: CAPPluginCall) {
        self.call = call
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    override var prefersStatusBarHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.07, green: 0.10, blue: 0.24, alpha: 1)

        let device = AVCaptureDevice.default(for: .video)
        guard let device, let input = try? AVCaptureDeviceInput(device: device) else {
            finish(value: nil, error: "Camera unavailable"); return
        }
        let output = AVCaptureMetadataOutput()
        session.addInput(input)
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: DispatchQueue.main)
        output.metadataObjectTypes = [.qr]

        previewLayer.session = session
        previewLayer.videoGravity = .resizeAspectFill
        previewLayer.frame = view.bounds
        view.layer.insertSublayer(previewLayer, at: 0)

        let side: CGFloat = min(view.bounds.width, view.bounds.height) * 0.70
        let cutRect = CGRect(x: (view.bounds.width - side) / 2,
                             y: (view.bounds.height - side) / 2 - 30,
                             width: side, height: side)

        // dark vignette with a rounded square hole around the reticle
        let dim = UIView(frame: view.bounds)
        dim.backgroundColor = .clear
        let shape = UIBezierPath(rect: view.bounds)
        shape.append(UIBezierPath(roundedRect: cutRect, cornerRadius: 28))
        let mask = CAShapeLayer()
        mask.path = shape.cgPath
        mask.fillRule = .evenOdd
        dim.layer.mask = mask
        dim.layer.backgroundColor = UIColor(red: 0.07, green: 0.10, blue: 0.24, alpha: 0.62).cgColor
        view.addSubview(dim)

        // white outer frame + brand-blue corner brackets
        let frame = UIView(frame: cutRect)
        frame.backgroundColor = .clear
        frame.layer.cornerRadius = 28
        frame.layer.borderWidth = 1
        frame.layer.borderColor = UIColor.white.withAlphaComponent(0.55).cgColor
        view.addSubview(frame)

        let cornerLength: CGFloat = 34
        let brand = UIColor(red: 0.094, green: 0.263, blue: 0.871, alpha: 1)  // --blue #1843DE
        for (ox, oy, dx, dy) in [(0, 0, cornerLength, 0), (0, 0, 0, cornerLength),
                                 (side, 0, -cornerLength, 0), (side, 0, 0, cornerLength),
                                 (0, side, cornerLength, 0), (0, side, 0, -cornerLength),
                                 (side, side, -cornerLength, 0), (side, side, 0, -cornerLength)] {
            let absX = dx < 0 ? ox + dx : ox
            let absY = dy < 0 ? oy + dy : oy
            let line = UIView(frame: CGRect(x: absX, y: absY, width: abs(dx), height: abs(dy)))
            line.backgroundColor = brand
            line.layer.cornerRadius = 3
            frame.addSubview(line)
        }

        // scanning laser line sweeping inside the reticle
        scanLine = UIView(frame: CGRect(x: 10, y: 10, width: side - 20, height: 3))
        scanLine.layer.cornerRadius = 1.5
        scanLine.backgroundColor = brand.withAlphaComponent(0.9)
        view.addSubview(scanLine)

        // headline + hint
        let title = UILabel()
        title.text = "Scan invitation QR"
        title.textColor = .white
        title.font = .systemFont(ofSize: 20, weight: .bold)
        title.textAlignment = .center
        title.frame = CGRect(x: 24, y: cutRect.minY - 72, width: view.bounds.width - 48, height: 28)
        view.addSubview(title)

        let hint = UILabel()
        hint.text = "Point the camera at the QR code on your friend's screen"
        hint.textColor = UIColor(white: 1, alpha: 0.85)
        hint.font = .systemFont(ofSize: 14)
        hint.numberOfLines = 2
        hint.textAlignment = .center
        hint.frame = CGRect(x: 32, y: cutRect.maxY + 24, width: view.bounds.width - 64, height: 40)
        view.addSubview(hint)

        // bottom brand line
        let brandLine = UILabel()
        brandLine.text = "AA · Split the bill."
        brandLine.textColor = UIColor(white: 1, alpha: 0.55)
        brandLine.font = .systemFont(ofSize: 13, weight: .medium)
        brandLine.textAlignment = .center
        brandLine.frame = CGRect(x: 24, y: view.bounds.height - 64, width: view.bounds.width - 48, height: 20)
        view.addSubview(brandLine)

        let cancel = UIButton(type: .system)
        cancel.setTitle("Cancel", for: .normal)
        cancel.setTitleColor(.white, for: .normal)
        cancel.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        cancel.frame = CGRect(x: 24, y: view.safeAreaInsets.top + 8, width: 90, height: 44)
        cancel.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
        view.addSubview(cancel)

        // laser sweep animation: top -> bottom -> top
        let sweepDistance = side - 40
        scanLine.frame.origin.y = cutRect.minY + 20
        reticleTimer = Timer.scheduledTimer(withTimeInterval: 1.8, repeats: true) { _ in
            UIView.animate(withDuration: 1.6, delay: 0, options: [.curveEaseInOut],
                           animations: { self.scanLine.frame.origin.y = cutRect.maxY - 22 },
                           completion: { _ in
                UIView.animate(withDuration: 1.6, delay: 0, options: [.curveEaseInOut],
                               animations: { self.scanLine.frame.origin.y = cutRect.minY + 20 })
            })
        }
        _ = sweepDistance

        DispatchQueue.global(qos: .userInitiated).async { [session] in
            session.startRunning()
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer.frame = view.bounds
    }

    @objc private func cancelTapped() { finish(value: nil, error: "cancelled") }

    func metadataOutput(_ output: AVCaptureMetadataOutput,
                        didOutput metadataObjects: [AVMetadataObject],
                        from connection: AVCaptureConnection) {
        guard !settled,
              let code = metadataObjects.compactMap({ $0 as? AVMetadataMachineReadableCodeObject }).first,
              code.type == .qr,
              let payload = code.stringValue else { return }
        settled = true
        session.stopRunning()
        finish(value: payload, error: nil)
    }

    private func finish(value: String?, error: String?) {
        reticleTimer?.invalidate()
        DispatchQueue.main.async {
            self.dismiss(animated: true) {
                if let value = value { self.call.resolve(["value": value]) }
                else if error == "cancelled" { self.call.reject("cancelled") }
                else { self.call.reject(error ?? "Scanner failed") }
            }
        }
    }
}
