import { io } from 'socket.io-client';
import { Voice } from './voice.js';

// One connection per page. Kept out of App.jsx so a hot reload of the UI doesn't open a second socket
// (which made every message, files included, show up twice).
export const socket = io({ autoConnect: false });
export const voice = new Voice(socket);
export const session = { userId: null }; // set from the server on hello
if (import.meta.hot) import.meta.hot.decline(); // editing this or voice.js reloads the page instead
