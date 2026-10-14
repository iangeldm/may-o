import { execFile } from "node:child_process"
import path from "node:path"

/** Corre un programa sin consola (ps, osascript, gio, sw_vers) y devuelve su salida. */
export function runProgram(
  file: string,
  argv: string[],
  env: Record<string, string> = {}
) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      /*turbopackIgnore: true*/ file,
      argv,
      {
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 10_000_000,
        env: { ...process.env, ...env }
      },
      (error, stdout, stderr) =>
        error
          ? reject(
              Object.assign(new Error(stderr.trim() || error.message), {
                code: (error as NodeJS.ErrnoException).code
              })
            )
          : resolve(stdout)
    )
  })
}

/** ¿El programa no existe en este equipo? (ENOENT al lanzarlo). */
export function isMissingProgram(error: unknown) {
  return (error as NodeJS.ErrnoException)?.code === "ENOENT"
}

/**
 * Las carpetas con nombre que comparten macOS y Linux (rutas POSIX). `names` cambia la
 * carpeta real de cada una (macOS: «Movies»; Linux: las de xdg-user-dirs).
 */
export function folderAliases(
  home: string,
  names: Partial<Record<FolderKind, string>> = {}
): Record<string, string> {
  const at = (kind: FolderKind) =>
    names[kind] ?? path.posix.join(home, DEFAULT[kind])
  return aliases(home, {
    desktop: at("desktop"),
    documents: at("documents"),
    downloads: at("downloads"),
    pictures: at("pictures"),
    music: at("music"),
    videos: at("videos")
  })
}

export type FolderKind =
  "desktop" | "documents" | "downloads" | "pictures" | "music" | "videos"

const DEFAULT: Record<FolderKind, string> = {
  desktop: "Desktop",
  documents: "Documents",
  downloads: "Downloads",
  pictures: "Pictures",
  music: "Music",
  videos: "Videos"
}

/** Los nombres con que la persona las dice (sin tildes ni espacios). */
export function aliases(
  home: string,
  folders: Record<FolderKind, string>
): Record<string, string> {
  return {
    escritorio: folders.desktop,
    desktop: folders.desktop,
    documentos: folders.documents,
    misdocumentos: folders.documents,
    documents: folders.documents,
    descargas: folders.downloads,
    downloads: folders.downloads,
    imagenes: folders.pictures,
    fotos: folders.pictures,
    pictures: folders.pictures,
    musica: folders.music,
    music: folders.music,
    videos: folders.videos,
    inicio: home,
    home,
    micarpeta: home
  }
}
