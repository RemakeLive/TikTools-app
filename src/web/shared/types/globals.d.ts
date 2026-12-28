export {};

declare global {
  interface Window {
    ipc?: { postMessage: (message: string) => void };
    __tiktoolsOwnerIpc?: Window['ipc'];
    __tiktoolsWebAccountAvailable?: boolean;
    __tiktoolsCustomSyncAvailable?: boolean;
    __tiktoolsManagerAvailable?: boolean;
    __webview_on_message__?: (message: string) => void;
    __tiktools_receive_batch__?: (messages: string[], generation?: number) => void;
    __tiktools_host_message_queue__?: string[];
    __tiktools_presentation_revision__?: number;
  }
}
