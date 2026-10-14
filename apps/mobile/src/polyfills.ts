import { Platform } from "react-native"
import structuredClone from "@ungap/structured-clone"
import { randomUUID } from "expo-crypto"
import { installRelativeTimeFormat } from "@/libs/relative-time"

/*
 * Lo que el AI SDK y `config/site.ts` necesitan y React Native no trae
 * (https://ai-sdk.dev/docs/getting-started/expo). Se importa primero en
 * `index.ts` (la entrada de la app).
 */

// `URL.canParse` (lo usa `config/site.ts`).
if (typeof URL.canParse !== "function") {
  URL.canParse = (url: string | URL, base?: string | URL) => {
    try {
      new URL(url, base)
      return true
    } catch {
      return false
    }
  }
}

// `Intl.RelativeTimeFormat` ("hace 5 minutos"): Hermes no lo trae.
installRelativeTimeFormat()

// `crypto.randomUUID` (ids de conversaciones nuevas, como en la web).
if (typeof globalThis.crypto?.randomUUID !== "function") {
  const target = (globalThis.crypto ?? {}) as Crypto
  Object.defineProperty(target, "randomUUID", {
    value: randomUUID,
    configurable: true
  })
  if (!globalThis.crypto) {
    Object.defineProperty(globalThis, "crypto", {
      value: target,
      configurable: true
    })
  }
}

if (Platform.OS !== "web") {
  const setupPolyfills = async () => {
    const { polyfillGlobal } =
      // @ts-expect-error: módulo interno de React Native sin tipos.
      await import("react-native/Libraries/Utilities/PolyfillFunctions")
    const { TextEncoderStream, TextDecoderStream } =
      await import("@stardazed/streams-text-encoding")

    if (!("structuredClone" in globalThis)) {
      polyfillGlobal("structuredClone", () => structuredClone)
    }
    polyfillGlobal("TextEncoderStream", () => TextEncoderStream)
    polyfillGlobal("TextDecoderStream", () => TextDecoderStream)
  }

  setupPolyfills()
}

export {}
