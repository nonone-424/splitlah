/** WeChat in-app browser (MicroMessenger) detection — download attributes and
 * file-save bridges don't work there; users must long-press an <img> instead. */
export const isWeChatBrowser = (): boolean =>
  typeof navigator !== "undefined" && /MicroMessenger/i.test(navigator.userAgent);
