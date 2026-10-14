import { Platform } from "react-native"
import { File, Paths } from "expo-file-system"
import * as Sharing from "expo-sharing"

/*
 * Guardar un archivo que arma la app (exportar conversaciones, descargar un
 * artefacto). En la web, la descarga del navegador (como may-o/src/libs/
 * download.ts); en el teléfono y el escritorio, se escribe en caché y se abre
 * el menú de compartir del sistema (Guardar en Archivos, enviarlo…).
 */

export async function saveFile(
  content: string | Uint8Array,
  fileName: string,
  mimeType: string
): Promise<void> {
  if (Platform.OS === "web") {
    const blob = new Blob([content as BlobPart], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return
  }

  const file = new File(Paths.cache, fileName)
  if (file.exists) file.delete()
  file.create()
  file.write(content)

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Este equipo no permite guardar archivos.")
  }
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName })
}
