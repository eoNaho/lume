import Foundation
import SWCompression
import UnrarKit

enum ArchiveBridgeError: LocalizedError {
  case missing
  case kind
  case empty
  case encrypted
  case tooBig
  case broken(String)

  var errorDescription: String? {
    switch self {
    case .missing: return "Arquivo ausente ou vazio."
    case .kind: return "O arquivo não é RAR (CBR) nem 7z (CB7)."
    case .empty: return "Nenhuma imagem neste arquivo."
    case .encrypted: return "Este quadrinho tem senha: não dá para abrir."
    case .tooBig: return "Este quadrinho descompactado passa de 1 GB."
    case .broken(let m): return m
    }
  }
}

enum ArchiveBridge {
  static let maxUnpacked = 1024 * 1024 * 1024
  static let maxFiles = 20_000

  static func extractToCbz(source: String, dest: String) throws -> Int {
    let src = URL(fileURLWithPath: source)
    guard let data = try? Data(contentsOf: src, options: .mappedIfSafe), data.count >= 8 else {
      throw ArchiveBridgeError.missing
    }
    let tmp = dest + ".part"
    let files: Int
    if isRar(data) {
      files = try extractRar(path: source, dest: tmp)
    } else if is7z(data.prefix(6)) {
      files = try extract7z(data: data, dest: tmp)
    } else {
      throw ArchiveBridgeError.kind
    }
    let out = URL(fileURLWithPath: dest)
    try? FileManager.default.removeItem(at: out)
    try FileManager.default.moveItem(at: URL(fileURLWithPath: tmp), to: out)
    return files
  }

  private static func isRar(_ data: Data) -> Bool {
    data.count >= 7 && data[0] == 0x52 && data[1] == 0x61 && data[2] == 0x72 && data[3] == 0x21 && data[4] == 0x1a && data[5] == 0x07
  }

  private static func is7z(_ bytes: Data.SubSequence) -> Bool {
    let b = Array(bytes)
    return b.count >= 6 && b[0] == 0x37 && b[1] == 0x7a && b[2] == 0xbc && b[3] == 0xaf && b[4] == 0x27 && b[5] == 0x1c
  }

  private static func keep(_ name: String) -> Bool {
    let n = name.replacingOccurrences(of: "\\", with: "/")
    if n.split(separator: "/").contains(where: { $0.hasPrefix(".") || $0 == "__MACOSX" }) { return false }
    if n.lowercased().hasSuffix("comicinfo.xml") { return true }
    return ["jpg", "jpeg", "png", "webp", "gif", "avif"].contains((n as NSString).pathExtension.lowercased())
  }

  private static func safeName(_ name: String) -> String? {
    let parts = name.replacingOccurrences(of: "\\", with: "/").split(separator: "/").filter { $0 != "." && $0 != ".." && !$0.isEmpty }
    return parts.isEmpty ? nil : parts.joined(separator: "/")
  }

  private static func extractRar(path: String, dest: String) throws -> Int {
    let archive: URKArchive
    do {
      archive = try URKArchive(path: path)
    } catch {
      throw ArchiveBridgeError.broken("Este CBR está corrompido ou incompleto.")
    }
    if archive.isPasswordProtected() { throw ArchiveBridgeError.encrypted }
    guard let names = try? archive.listFilenames() else { throw ArchiveBridgeError.broken("Este CBR está corrompido ou incompleto.") }
    let kept = names.compactMap { n -> String? in
      guard let s = safeName(n), keep(s) else { return nil }
      return n
    }
    if kept.isEmpty { throw ArchiveBridgeError.empty }
    var entries: [(String, Data)] = []
    var total = 0
    for name in kept {
      guard let data = try? archive.extractData(fromFile: name) else { continue }
      total += data.count
      if total > maxUnpacked { throw ArchiveBridgeError.tooBig }
      if entries.count >= maxFiles { throw ArchiveBridgeError.tooBig }
      guard let safe = safeName(name) else { continue }
      entries.append((safe, data))
    }
    if entries.isEmpty { throw ArchiveBridgeError.empty }
    try ZipStore.write(entries, to: dest)
    return entries.count
  }

  private static func extract7z(data: Data, dest: String) throws -> Int {
    let all: [String: Data]
    do {
      all = try SevenZipContainer.open(container: data)
    } catch {
      throw ArchiveBridgeError.broken("Não deu para abrir este CB7.")
    }
    var entries: [(String, Data)] = []
    var total = 0
    for (name, bytes) in all {
      guard let safe = safeName(name), keep(safe) else { continue }
      total += bytes.count
      if total > maxUnpacked { throw ArchiveBridgeError.tooBig }
      if entries.count >= maxFiles { throw ArchiveBridgeError.tooBig }
      entries.append((safe, bytes))
    }
    if entries.isEmpty { throw ArchiveBridgeError.empty }
    try ZipStore.write(entries, to: dest)
    return entries.count
  }
}

/// Zip só com STORE: as imagens já vêm comprimidas.
enum ZipStore {
  static func write(_ files: [(String, Data)], to path: String) throws {
    var out = Data()
    var central = Data()
    var offset = 0
    for (name, payload) in files {
      let nameData = Data(name.utf8)
      let crc = crc32(payload)
      var local = Data()
      local.append(contentsOf: [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00])
      local.append(u32(crc))
      local.append(u32(UInt32(payload.count)))
      local.append(u32(UInt32(payload.count)))
      local.append(u16(UInt16(nameData.count)))
      local.append(u16(0))
      local.append(nameData)
      local.append(payload)
      var cen = Data()
      cen.append(contentsOf: [0x50, 0x4b, 0x01, 0x02, 0x14, 0x00, 0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00])
      cen.append(u32(crc))
      cen.append(u32(UInt32(payload.count)))
      cen.append(u32(UInt32(payload.count)))
      cen.append(u16(UInt16(nameData.count)))
      cen.append(contentsOf: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
      cen.append(u32(UInt32(offset)))
      cen.append(nameData)
      offset += local.count
      out.append(local)
      central.append(cen)
    }
    let cdOffset = offset
    out.append(central)
    var end = Data()
    end.append(contentsOf: [0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0])
    end.append(u16(UInt16(files.count)))
    end.append(u16(UInt16(files.count)))
    end.append(u32(UInt32(central.count)))
    end.append(u32(UInt32(cdOffset)))
    end.append(u16(0))
    out.append(end)
    try out.write(to: URL(fileURLWithPath: path))
  }

  private static func u16(_ v: UInt16) -> Data {
    var le = v.littleEndian
    return Data(bytes: &le, count: 2)
  }

  private static func u32(_ v: UInt32) -> Data {
    var le = v.littleEndian
    return Data(bytes: &le, count: 4)
  }

  private static func crc32(_ data: Data) -> UInt32 {
    var crc: UInt32 = 0xFFFF_FFFF
    for byte in data {
      crc = crc32Table[Int((crc ^ UInt32(byte)) & 0xFF)] ^ (crc >> 8)
    }
    return crc ^ 0xFFFF_FFFF
  }
}

private let crc32Table: [UInt32] = (0..<256).map { i -> UInt32 in
  var c = UInt32(i)
  for _ in 0..<8 { c = (c & 1) != 0 ? (0xEDB88320 ^ (c >> 1)) : (c >> 1) }
  return c
}
