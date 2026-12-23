import ImageIO
import UIKit
import UniformTypeIdentifiers

/// "Recipe Rhythm" in the iPhone Share menu.
///
/// It takes a link, some text or up to 3 pictures, leaves them in the
/// SharedMailbox, and opens the app, where Forage reads them. It never talks
/// to the internet and holds no login, so there's nothing here to sign in to.
class ShareViewController: UIViewController {
    private let message = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let doneButton = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        buildCard()
        Task { await collect() }
    }

    // MARK: - Collecting

    private func collect() async {
        var text = ""
        var url = ""
        var jpegs: [Data] = []

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        for provider in items.flatMap({ $0.attachments ?? [] }) {
            if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                if jpegs.count < 3, let jpeg = await loadJPEG(provider) { jpegs.append(jpeg) }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                if url.isEmpty, let link = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL,
                   !link.isFileURL {
                    url = link.absoluteString
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                if text.isEmpty, let words = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                    text = String(words.prefix(2000))
                }
            }
        }

        guard !(text.isEmpty && url.isEmpty && jpegs.isEmpty) else {
            show("Couldn’t read that. Try a screenshot of the recipe.")
            return
        }
        do {
            try SharedMailbox.put(text: text, url: url, jpegs: jpegs)
        } catch {
            show("Couldn’t pass that along. Try again.")
            return
        }
        openApp()
    }

    /// Shrunk while it's being read, because iOS stops a Share menu entry that uses much memory.
    /// 1600px matches prepareScreenshot in src/lib/recipeIngredients.js.
    private func loadJPEG(_ provider: NSItemProvider) async -> Data? {
        let original: Data? = await withCheckedContinuation { done in
            _ = provider.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in
                done.resume(returning: data)
            }
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1600
        ]
        // Some apps, and the screenshot preview, hand over a picture instead of a file.
        if original == nil, provider.canLoadObject(ofClass: UIImage.self) {
            return await withCheckedContinuation { done in
                _ = provider.loadObject(ofClass: UIImage.self) { image, _ in
                    done.resume(returning: (image as? UIImage)?.jpegData(compressionQuality: 0.85))
                }
            }
        }
        guard let data = original,
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: image).jpegData(compressionQuality: 0.85)
    }

    // MARK: - Opening the app

    /// iOS has no official way for a Share menu entry to open its app, so this
    /// asks the app object up the chain. If iOS refuses, nothing is lost: the
    /// item waits in the mailbox until she opens Recipe Rhythm herself.
    private func openApp() {
        guard let url = URL(string: "reciperhythm://shared") else { return }
        var responder: UIResponder? = self
        while let current = responder {
            if let app = current as? UIApplication {
                app.open(url, options: [:]) { [weak self] opened in
                    if opened { self?.finish() } else { self?.askToOpen() }
                }
                return
            }
            responder = current.next
        }
        askToOpen()
    }

    private func askToOpen() {
        show("Saved. Open Recipe Rhythm to finish adding it.")
    }

    @objc private func finish() {
        extensionContext?.completeRequest(returningItems: nil)
    }

    // MARK: - The little card

    private func show(_ text: String) {
        spinner.stopAnimating()
        message.text = text
        doneButton.isHidden = false
        UIAccessibility.post(notification: .announcement, argument: text)
    }

    private func buildCard() {
        view.backgroundColor = UIColor.black.withAlphaComponent(0.3)
        message.text = "Sending to Recipe Rhythm…"
        message.font = .preferredFont(forTextStyle: .body)
        message.adjustsFontForContentSizeCategory = true
        message.numberOfLines = 0
        message.textAlignment = .center
        doneButton.setTitle("Done", for: .normal)
        doneButton.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        doneButton.addTarget(self, action: #selector(finish), for: .touchUpInside)
        doneButton.isHidden = true
        spinner.startAnimating()

        let stack = UIStackView(arrangedSubviews: [spinner, message, doneButton])
        stack.axis = .vertical
        stack.spacing = 16
        stack.isLayoutMarginsRelativeArrangement = true
        stack.layoutMargins = UIEdgeInsets(top: 24, left: 24, bottom: 24, right: 24)
        stack.backgroundColor = .systemBackground
        stack.layer.cornerRadius = 20
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.widthAnchor.constraint(equalToConstant: 280),
            doneButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        ])
    }
}
