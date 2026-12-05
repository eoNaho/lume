package app.lume.archive

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class LumeArchiveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LumeArchive")

    Function("isAvailable") { true }

    AsyncFunction("extractToCbz") { source: String, dest: String ->
      val src = pathOf(source)
      val out = pathOf(dest)
      val files = ArchiveExtractor.extractToCbz(src, out)
      mapOf("files" to files)
    }
  }

  private fun pathOf(uri: String): File {
    val parsed = Uri.parse(uri)
    val path = if (parsed.scheme == "file") parsed.path else uri
    if (path.isNullOrBlank()) throw IllegalArgumentException("Caminho inválido.")
    return File(path)
  }
}
