/// <reference types="vite/client" />

// Lets plain TypeScript tools (ESLint) understand `.vue` imports. vue-tsc reads the real types.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent;
  export default component;
}
