export type WebhookApp = 'slack' | 'discord';

/** The only addresses we will send to, so a webhook can never point the server at something private. */
const ALLOWED: Record<WebhookApp, RegExp> = {
  slack: /^https:\/\/hooks\.slack\.com\/services\/[\w/-]+$/,
  discord: /^https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/,
};

export const isWebhookUrl = (app: WebhookApp, url: string): boolean => ALLOWED[app].test(url);

const escapeSlack = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Neither payload lets the text mention people or channels. */
const payload: Record<WebhookApp, (text: string) => object> = {
  slack: (text) => ({ text: escapeSlack(text) }),
  discord: (text) => ({ content: text.slice(0, 2000), allowed_mentions: { parse: [] } }),
};

export const sendWebhook = async (app: WebhookApp, url: string, text: string) => {
  if (!isWebhookUrl(app, url)) {
    throw new Error(`Refusing to send to a ${app} webhook that is not on ${app}.`);
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload[app](text)),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`${app} answered ${response.status}.`);
  }
};
