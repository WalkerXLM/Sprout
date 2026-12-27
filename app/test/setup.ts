// jsdom replaces Uint8Array, but TextEncoder still returns Node's, which stellar-sdk rejects.
globalThis.Uint8Array = Object.getPrototypeOf(Buffer);
