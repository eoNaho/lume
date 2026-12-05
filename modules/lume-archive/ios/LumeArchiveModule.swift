import ExpoModulesCore

public class LumeArchiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LumeArchive")
    Function("isAvailable") { true }
    AsyncFunction("extractToCbz") { (source: String, dest: String) in
      let files = try ArchiveBridge.extractToCbz(source: Self.path(source), dest: Self.path(dest))
      return ["files": files]
    }
  }

  private static func path(_ uri: String) -> String {
    if let url = URL(string: uri), url.scheme == "file" {
      return url.path
    }
    return uri
  }
}
