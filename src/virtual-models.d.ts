/// <reference types="vite/client" />

declare module 'virtual:solmar-models' {
  /** Names of the optional GLB files that exist in public/models right now. */
  const files: string[];
  export default files;
}

/** Recorded tracks present in public/audio at build time. */
declare module 'virtual:solmar-audio' {
  const files: string[];
  export default files;
}
