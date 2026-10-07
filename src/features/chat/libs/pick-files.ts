import { Platform } from "react-native"
import type { FileUIPart } from "ai"
import * as DocumentPicker from "expo-document-picker"
import { File } from "expo-file-system"
import * as ImagePicker from "expo-image-picker"
import { SITE } from "@/config/site"

/*
 * Los adjuntos del cuadro de texto. Viajan dentro del mensaje como "data:…"
 * (igual que en la web); el servidor los sube a Storage.
 */

const { maxFiles, maxFileMb } = SITE.limits.attachments
const MAX_BYTES = maxFileMb * 1024 * 1024

// Los mismos avisos que la web (chat-form.tsx).
export const FILE_ERRORS = {
  accept: "Ese tipo de archivo no se puede adjuntar.",
  max_file_size: `Cada archivo puede pesar hasta ${maxFileMb} MB.`,
  max_files: `Puedes adjuntar hasta ${maxFiles} archivos.`,
  permission: "Sin permiso no podemos abrir tus fotos ni la cámara."
}

export type PickError = keyof typeof FILE_ERRORS

export interface PickResult {
  files: FileUIPart[]
  error?: PickError
}

interface Picked {
  uri: string
  name: string
  mediaType: string
  size?: number
  base64?: string | null
}

/** Fotos de la galería (solo modelos que ven imágenes). */
export async function pickImages(room: number): Promise<PickResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) return { files: [], error: "permission" }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: Math.max(1, room),
    base64: true,
    quality: 0.85
  })
  if (result.canceled) return { files: [] }

  return toParts(
    result.assets.map((asset) => ({
      uri: asset.uri,
      name: asset.fileName ?? "imagen.jpg",
      mediaType: asset.mimeType ?? "image/jpeg",
      size: asset.fileSize,
      base64: asset.base64
    })),
    room
  )
}

/** Una foto con la cámara. */
export async function takePhoto(room: number): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) return { files: [], error: "permission" }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    base64: true,
    quality: 0.85
  })
  if (result.canceled) return { files: [] }

  const [asset] = result.assets
  return toParts(
    [
      {
        uri: asset.uri,
        name: asset.fileName ?? "foto.jpg",
        mediaType: asset.mimeType ?? "image/jpeg",
        size: asset.fileSize,
        base64: asset.base64
      }
    ],
    room
  )
}

/** Documentos: PDF (y también imágenes si el modelo las ve). */
export async function pickDocuments(
  room: number,
  withImages: boolean
): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: withImages ? ["image/*", "application/pdf"] : ["application/pdf"],
    multiple: true,
    copyToCacheDirectory: true
  })
  if (result.canceled) return { files: [] }

  return toParts(
    result.assets.map((asset) => ({
      uri: asset.uri,
      name: asset.name,
      mediaType: asset.mimeType ?? "application/pdf",
      size: asset.size
    })),
    room
  )
}

async function toParts(picked: Picked[], room: number): Promise<PickResult> {
  const error: PickError | undefined =
    picked.length > room ? "max_files" : undefined
  const files: FileUIPart[] = []

  for (const item of picked.slice(0, room)) {
    const accepted =
      item.mediaType.startsWith("image/") ||
      item.mediaType === "application/pdf"
    if (!accepted) return { files, error: "accept" }

    const base64 = item.base64 ?? (await readBase64(item.uri))
    // El tamaño real: lo que dice el selector o lo que pesa el base64.
    const bytes = item.size ?? Math.floor((base64.length * 3) / 4)
    if (bytes > MAX_BYTES) return { files, error: "max_file_size" }

    files.push({
      type: "file",
      mediaType: item.mediaType,
      filename: item.name,
      url: `data:${item.mediaType};base64,${base64}`
    })
  }
  return { files, error }
}

async function readBase64(uri: string): Promise<string> {
  if (Platform.OS === "web") {
    if (uri.startsWith("data:")) return uri.slice(uri.indexOf(",") + 1)
    const blob = await (await fetch(uri)).blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    return dataUrl.slice(dataUrl.indexOf(",") + 1)
  }
  return new File(uri).base64()
}
