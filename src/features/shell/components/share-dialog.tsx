import { useEffect, useState } from "react"
import { Share, StyleSheet, View } from "react-native"
import * as Clipboard from "expo-clipboard"
import { CheckIcon, CopyIcon, LinkIcon, Share2Icon } from "lucide-react-native"
import { DialogButton } from "@/components/dialogs"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import {
  getChatShare,
  shareChat,
  unshareChat
} from "@/features/chat/api/chat-settings"
import { RADIUS, useTheme } from "@/theme"

/**
 * Compartir una conversación por enlace: crearlo, copiarlo o cortarlo. Se
 * monta solo al abrirlo (ahí pregunta si ya tiene enlace). El enlace es de la
 * web: cualquiera lo abre en el navegador.
 */
export function ShareDialog({
  chatId,
  title,
  onClose
}: {
  chatId: string
  title: string
  onClose: () => void
}) {
  const { colors } = useTheme()
  // `undefined`: cargando; `null`: no se comparte.
  const [shareId, setShareId] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const link = shareId ? `${SITE.site.url}${SITE.routes.share}/${shareId}` : ""

  useEffect(() => {
    let cancelled = false
    getChatShare(chatId)
      .then((id) => {
        if (!cancelled) setShareId(id)
      })
      .catch(() => {
        if (!cancelled) {
          setShareId(null)
          setError(
            "No pudimos revisar si ya se comparte. Cierra y vuelve a abrir."
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [chatId])

  async function create() {
    setBusy(true)
    const result = await shareChat(chatId)
    setBusy(false)
    setError(result.error ?? "")
    if (result.shareId) setShareId(result.shareId)
  }

  async function stop() {
    setBusy(true)
    const result = await unshareChat(chatId)
    setBusy(false)
    setError(result.error ?? "")
    if (!result.error) setShareId(null)
  }

  async function copy() {
    await Clipboard.setStringAsync(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Compartir “${title}”`}
      description="Cualquiera con el enlace podrá leerla, sin iniciar sesión, tal como esté (también lo que escribas después). Los adjuntos y lo que devolvieron las herramientas no se muestran."
      footer={
        <>
          {shareId ? (
            <DialogButton
              disabled={busy}
              onPress={stop}
            >
              Dejar de compartir
            </DialogButton>
          ) : (
            <DialogButton onPress={onClose}>Cancelar</DialogButton>
          )}
          {shareId === null && (
            <DialogButton
              tone="primary"
              disabled={busy}
              onPress={create}
            >
              Crear enlace
            </DialogButton>
          )}
          {shareId && (
            <DialogButton
              tone="primary"
              onPress={onClose}
            >
              Listo
            </DialogButton>
          )}
        </>
      }
    >
      {shareId === undefined && (
        <Text
          variant="small"
          tone="muted"
        >
          Revisando…
        </Text>
      )}

      {shareId && (
        <>
          <View style={[styles.link, { backgroundColor: colors.sidebar }]}>
            <Icon
              icon={LinkIcon}
              color="mutedForeground"
            />
            <Text
              variant="small"
              numberOfLines={1}
              selectable
              style={styles.flex}
            >
              {link}
            </Text>
            <Button
              size="sm"
              onPress={copy}
            >
              <Icon
                icon={copied ? CheckIcon : CopyIcon}
                size={14}
                color="background"
              />
              <Text
                variant="label"
                tone="inverse"
              >
                {copied ? "Copiado" : "Copiar"}
              </Text>
            </Button>
          </View>
          <Button
            variant="ghost"
            style={styles.start}
            onPress={() => Share.share({ message: link, url: link })}
          >
            <Icon
              icon={Share2Icon}
              size={14}
            />
            <Text variant="label">Enviar con otra app</Text>
          </Button>
        </>
      )}

      {error ? (
        <Text
          variant="small"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: "flex-start" },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.xl,
    padding: 6,
    paddingLeft: 12
  }
})
