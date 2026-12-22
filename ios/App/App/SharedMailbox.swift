import Foundation

/// The mailbox between the Share menu entry and the app.
///
/// iOS runs the two as separate programs that can't see each other's files,
/// except in an "App Group" folder they both have the key to. The Share menu
/// entry drops one shared item here; the app takes it out.
/// Both targets compile this file, so they always agree on the format.
struct SharedItem: Codable {
    var text = ""
    var url = ""
    /// File names, next to item.json.
    var images: [String] = []

    var isEmpty: Bool { text.isEmpty && url.isEmpty && images.isEmpty }
}

enum SharedMailbox {
    static let appGroup = "group.dev.reciperhythm.app"

    private static var folder: URL? {
        FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
            .appendingPathComponent("shared", isDirectory: true)
    }

    private static func itemFile(in folder: URL) -> URL {
        folder.appendingPathComponent("item.json")
    }

    static var hasMail: Bool {
        guard let folder = folder else { return false }
        return FileManager.default.fileExists(atPath: itemFile(in: folder).path)
    }

    /// Replaces anything still waiting. item.json is written last, so the app never sees half an item.
    static func put(text: String, url: String, jpegs: [Data]) throws {
        guard let folder = folder else { throw CocoaError(.fileNoSuchFile) }
        try? FileManager.default.removeItem(at: folder)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var item = SharedItem(text: text, url: url)
        for (index, jpeg) in jpegs.enumerated() {
            let name = "\(index).jpg"
            try jpeg.write(to: folder.appendingPathComponent(name))
            item.images.append(name)
        }
        try JSONEncoder().encode(item).write(to: itemFile(in: folder), options: .atomic)
    }

    /// Empties the mailbox. nil when nothing is waiting.
    static func take() -> (item: SharedItem, jpegs: [Data])? {
        guard let folder = folder,
              let data = try? Data(contentsOf: itemFile(in: folder)),
              let item = try? JSONDecoder().decode(SharedItem.self, from: data) else { return nil }
        let jpegs = item.images.compactMap { try? Data(contentsOf: folder.appendingPathComponent($0)) }
        try? FileManager.default.removeItem(at: folder)
        return (item, jpegs)
    }
}
