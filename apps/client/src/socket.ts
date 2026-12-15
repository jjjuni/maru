import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@maru/shared';
import { Voice } from './voice.ts';

// One connection per page. Kept out of App.tsx so a hot reload of the UI doesn't open a second socket
// (which made every message, files included, show up twice).
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ autoConnect: false });
export const voice = new Voice(socket);
export const session = { userId: '' }; // set from the server on hello
// Editing this file or voice.ts must not leave the old connection running next to a new one, so reload the page.
// (Vite's hot.decline() is a no-op. The module's re-run makes a new socket, but it never connects: autoConnect is off.)
import.meta.hot?.accept(() => location.reload());
