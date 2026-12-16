package it.marcocrupi.voxtacta

import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.File

internal object AndroidFiles : FileOps {
  override fun kind(file: File): Kind? = try {
    val mode = Os.lstat(file.path).st_mode
    when {
      OsConstants.S_ISREG(mode) -> Kind.FILE
      OsConstants.S_ISDIR(mode) -> Kind.DIRECTORY
      else -> Kind.OTHER
    }
  } catch (error: ErrnoException) {
    if (error.errno != OsConstants.ENOENT) throw error
    null
  }

  override fun sync(folder: File) {
    val fd = Os.open(folder.path, OsConstants.O_RDONLY, 0)
    try {
      check(OsConstants.S_ISDIR(Os.fstat(fd).st_mode))
      Os.fsync(fd)
    } finally {
      Os.close(fd)
    }
  }

  private fun change(action: () -> Unit) {
    try {
      action()
    } catch (error: ErrnoException) {
      if (error.errno == OsConstants.EIO) throw Uncertain()
      throw error
    }
  }

  override fun replace(source: File, target: File) = change { Os.rename(source.path, target.path) }
}
