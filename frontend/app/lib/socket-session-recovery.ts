import type { Socket } from 'socket.io-client';
import { getAccessToken, getAccessTokenPrincipalId, getSessionGeneration } from './auth-session';
import { recoverPublicSession } from './api';

/**
 * A server-initiated Socket.IO disconnect disables automatic reconnection.
 * Restore the original authenticated principal using the canonical cookie
 * refresh owner, then rejoin rooms and let each consumer REST-resnapshot.
 * Never retry after logout, account switch or a rejected refresh.
 */
export function bindPublicSocketSessionRecovery(socket: Socket, principalId: string): () => void {
  const generation = getSessionGeneration();
  let connectedToken = getAccessToken();
  let attempted = false;
  let disposed = false;
  const belongsToSession = () => !disposed &&
    getSessionGeneration() === generation &&
    getAccessTokenPrincipalId() === principalId;

  const reconnect = () => {
    if (!belongsToSession() || attempted || socket.connected) return;
    const currentToken = getAccessToken();
    if (!currentToken) return;
    attempted = true;
    // Another HTTP request may already have rotated credentials. Reuse the
    // replacement access token without rotating its refresh cookie twice.
    const recover = currentToken !== connectedToken
      ? Promise.resolve(true)
      : recoverPublicSession(`Bearer ${currentToken}`);
    void recover.then((ready) => {
      if (ready && belongsToSession() && getAccessToken() && !socket.connected) {
        socket.connect();
      }
    }).catch(() => undefined);
  };

  const onConnect = () => {
    connectedToken = getAccessToken();
    attempted = false;
  };
  const onDisconnect = (reason: string) => {
    if (reason === 'io server disconnect') reconnect();
  };
  const onConnectError = (error: Error) => {
    if (error.message === 'Unauthorized') reconnect();
  };
  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('connect_error', onConnectError);
  return () => {
    disposed = true;
    socket.off('connect', onConnect);
    socket.off('disconnect', onDisconnect);
    socket.off('connect_error', onConnectError);
  };
}
