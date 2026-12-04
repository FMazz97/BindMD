import type { BindmdApi } from '../../shared/types';

declare global {
  interface Window {
    bindmd: BindmdApi;
  }
}

export {};
