package app.lume.archive

import com.github.junrar.Archive
import com.github.junrar.exception.RarException
import com.github.junrar.rarfile.FileHeader
import org.apache.commons.compress.archivers.sevenz.SevenZFile
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/** Descompacta RAR (CBR) e 7z (CB7) para um zip STORED/DEFLATE-0, com teto contra bomba. */
object ArchiveExtractor {
  private const val MAX_UNPACKED = 1024L * 1024L * 1024L
  private const val MAX_FILES = 20_000
  private val IMAGE = Regex("\\.(jpe?g|png|webp|gif|avif)$", RegexOption.IGNORE_CASE)

  fun extractToCbz(source: File, dest: File): Int {
    if (!source.exists() || source.length() < 8) throw IllegalArgumentException("Arquivo ausente ou vazio.")
    dest.parentFile?.mkdirs()
    val sig = source.inputStream().use { it.readNBytes(8) }
    return when {
      isRar(sig) -> extractRar(source, dest)
      is7z(sig) -> extract7z(source, dest)
      else -> throw IllegalArgumentException("O arquivo não é RAR (CBR) nem 7z (CB7).")
    }
  }

  private fun isRar(b: ByteArray) =
    b.size >= 7 && b[0] == 0x52.toByte() && b[1] == 0x61.toByte() && b[2] == 0x72.toByte() &&
      b[3] == 0x21.toByte() && b[4] == 0x1a.toByte() && b[5] == 0x07.toByte()

  private fun is7z(b: ByteArray) =
    b.size >= 6 && b[0] == 0x37.toByte() && b[1] == 0x7a.toByte() && b[2] == 0xbc.toByte() &&
      b[3] == 0xaf.toByte() && b[4] == 0x27.toByte() && b[5] == 0x1c.toByte()

  private fun safeName(name: String): String? {
    val parts = name.replace('\\', '/').split('/').filter { it.isNotEmpty() && it != "." && it != ".." }
    if (parts.isEmpty()) return null
    return parts.joinToString("/")
  }

  private fun keep(name: String) =
    name.equals("ComicInfo.xml", ignoreCase = true) ||
      (IMAGE.containsMatchIn(name) && !name.contains("__MACOSX") && !name.split('/').any { it.startsWith('.') })

  private fun extractRar(source: File, dest: File): Int {
    val tmp = File(dest.absolutePath + ".part")
    try {
      Archive(source).use { archive ->
        if (archive.isEncrypted) throw IllegalArgumentException("Este CBR tem senha: não dá para abrir.")
        var total = 0L
        var count = 0
        val headers = mutableListOf<FileHeader>()
        for (h in archive.fileHeaders) {
          if (h.isDirectory) continue
          val name = safeName(h.fileName) ?: continue
          if (!keep(name)) continue
          if (h.isEncrypted) throw IllegalArgumentException("Este CBR tem senha: não dá para abrir.")
          total += h.unpSize
          count++
          if (total > MAX_UNPACKED) throw IllegalArgumentException("Este quadrinho descompactado passa de 1 GB.")
          if (count > MAX_FILES) throw IllegalArgumentException("Este quadrinho tem arquivos demais.")
          headers += h
        }
        if (headers.isEmpty()) throw IllegalArgumentException("Nenhuma imagem neste arquivo.")
        zipTo(tmp) { zos ->
          for (h in headers) {
            val name = safeName(h.fileName) ?: continue
            archive.getInputStream(h).use { input ->
              zos.putNextEntry(ZipEntry(name))
              input.copyTo(zos)
              zos.closeEntry()
            }
          }
        }
        return commit(tmp, dest, headers.size)
      }
    } catch (e: RarException) {
      tmp.delete()
      if (e.message?.contains("password", ignoreCase = true) == true) {
        throw IllegalArgumentException("Este CBR tem senha: não dá para abrir.")
      }
      throw IllegalArgumentException("Este CBR está corrompido ou incompleto.")
    } catch (e: IllegalArgumentException) {
      tmp.delete()
      throw e
    } catch (e: Exception) {
      tmp.delete()
      throw IllegalArgumentException(e.message ?: "Não deu para abrir este CBR.")
    }
  }

  private fun extract7z(source: File, dest: File): Int {
    val tmp = File(dest.absolutePath + ".part")
    try {
      SevenZFile.builder().setFile(source).get().use { seven ->
        val names = mutableListOf<Pair<String, Long>>()
        var total = 0L
        while (true) {
          val entry = seven.nextEntry ?: break
          if (entry.isDirectory) continue
          val name = safeName(entry.name) ?: continue
          if (!keep(name)) continue
          total += entry.size
          if (total > MAX_UNPACKED) throw IllegalArgumentException("Este quadrinho descompactado passa de 1 GB.")
          if (names.size + 1 > MAX_FILES) throw IllegalArgumentException("Este quadrinho tem arquivos demais.")
          names += name to entry.size
        }
        if (names.isEmpty()) throw IllegalArgumentException("Nenhuma imagem neste arquivo.")
      }
      // SevenZFile é sequencial: abre de novo para copiar
      SevenZFile.builder().setFile(source).get().use { seven ->
        zipTo(tmp) { zos ->
          while (true) {
            val entry = seven.nextEntry ?: break
            if (entry.isDirectory) continue
            val name = safeName(entry.name) ?: continue
            if (!keep(name)) continue
            zos.putNextEntry(ZipEntry(name))
            val buf = ByteArray(64 * 1024)
            while (true) {
              val n = seven.read(buf)
              if (n <= 0) break
              zos.write(buf, 0, n)
            }
            zos.closeEntry()
          }
        }
      }
      return commit(tmp, dest, namesCount(tmp))
    } catch (e: IllegalArgumentException) {
      tmp.delete()
      throw e
    } catch (e: Exception) {
      tmp.delete()
      throw IllegalArgumentException(e.message ?: "Não deu para abrir este CB7.")
    }
  }

  private fun zipTo(file: File, write: (ZipOutputStream) -> Unit) {
    ZipOutputStream(BufferedOutputStream(FileOutputStream(file))).use { zos ->
      zos.setLevel(0)
      write(zos)
    }
  }

  private fun commit(tmp: File, dest: File, files: Int): Int {
    if (dest.exists()) dest.delete()
    if (!tmp.renameTo(dest)) {
      tmp.copyTo(dest, overwrite = true)
      tmp.delete()
    }
    return files
  }

  private fun namesCount(zip: File): Int {
    java.util.zip.ZipFile(zip).use { return it.size() }
  }
}
