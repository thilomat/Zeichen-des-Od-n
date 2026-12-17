// Share the WebAssembly runtime, never the state of the dice and settlement worlds.
import HavokPhysics from '@babylonjs/havok'
import type { HavokPhysicsWithBindings } from '@babylonjs/havok'
declare const __HAVOK__: string
let runtime: Promise<HavokPhysicsWithBindings> | undefined
export function havok(binary?: Uint8Array) {
  return (runtime ??= HavokPhysics({
    wasmBinary: (binary ?? Uint8Array.from(atob(__HAVOK__), (c) => c.charCodeAt(0)))
      .buffer as ArrayBuffer,
    locateFile: (name) => name,
  }))
}
