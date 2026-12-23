/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

declare module 'virtual:lan-hosts' {
  const hosts: readonly string[];
  export default hosts;
}

declare module '*?raw' {
  const src: string;
  export default src;
}
