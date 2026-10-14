// Lo que las páginas y las rutas de /api/remote usan para hablar con tu servidor.
import "server-only"

export { RemoteError, readRemote, remoteFetch } from "./libs/remote-client"
export { isRemoteId } from "./libs/remote-ids"
export { toRemoteTurn } from "./libs/remote-message"
export {
  getRemoteMe,
  getRemoteThread,
  listRemoteThreads
} from "./libs/remote-threads"
