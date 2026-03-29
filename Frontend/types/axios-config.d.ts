import 'axios';

declare module 'axios' {
  export interface AxiosRequestConfig<D = any> {
    skipAuthHandling?: boolean;
    skipGlobalErrorEvent?: boolean;
    _retry?: boolean;
  }
}
