/** Poll síncrono na confirmação WhatsApp (submit + consult Focus na mesma requisição). */
export type ChannelEmitSyncPollOptions = {
  maxPolls: number;
  delayMs: number;
};

export function resolveChannelEmitSyncPollOptions(input: {
  nodeEnv: string;
  focusMock: boolean;
  focusBaseUrl: string;
  exeqFocusProfile?: string;
}): ChannelEmitSyncPollOptions {
  if (input.nodeEnv === "test") {
    return { maxPolls: 5, delayMs: 0 };
  }

  const prodFocus =
    input.exeqFocusProfile === "production" ||
    input.focusBaseUrl.includes("api.focusnfe.com.br");

  if (prodFocus && !input.focusMock) {
    return { maxPolls: 48, delayMs: 5000 };
  }

  return { maxPolls: 20, delayMs: 3000 };
}
