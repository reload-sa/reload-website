type FacebookSdk = {
  init(
    options: {
      appId: string;
      version: string;
      xfbml: boolean;
      autoLogAppEvents: boolean;
    },
  ): void;
  login(
    callback: (response: { authResponse?: { code?: string } }) => void,
    options: Record<string, unknown>,
  ): void;
};
type Session = {
  phoneId: string;
  wabaId: string;
  businessId?: string;
  coexistence: boolean;
};
export type CampaignSignupConfig = {
  attempt: string;
  appId: string;
  configId: string;
  version: string;
};
type FacebookWindow = Window & { FB?: FacebookSdk };

let loading: Promise<FacebookSdk> | undefined;
function facebook(): Promise<FacebookSdk> {
  const win = window as FacebookWindow;
  if (win.FB) return Promise.resolve(win.FB);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    const timeout = window.setTimeout(() => fail(), 12000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      loading = undefined;
      reject(new Error("signup_unavailable"));
    }
    script.onload = () => {
      if (!win.FB) {
        fail();
        return;
      }
      clearTimeout(timeout);
      resolve(win.FB);
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}
export async function prepareCampaignSignup() {
  await facebook();
}
export function requestCampaignNumber(
  config: CampaignSignupConfig,
  preferCoexistence: boolean,
) {
  const sdk = (window as FacebookWindow).FB;
  if (!sdk) throw new Error("signup_unavailable");
  sdk.init({
    appId: config.appId,
    version: config.version,
    xfbml: false,
    autoLogAppEvents: false,
  });
  return new Promise<Session & { code: string; attempt: string }>(
    (resolve, reject) => {
      let session: Session | undefined;
      let code: string | undefined;
      const lifetime = window.setTimeout(
        () => stop(new Error("signup_incomplete")),
        10 * 60 * 1000,
      );
      let redeem: number | undefined;
      function stop(error?: Error) {
        clearTimeout(lifetime);
        if (redeem !== undefined) {
          clearTimeout(redeem);
        }
        window.removeEventListener("message", onMessage);
        if (error) reject(error);
        else if (session && code) {
          resolve({ ...session, code, attempt: config.attempt });
        }
      }
      function onMessage(event: MessageEvent) {
        let origin: URL;
        try {
          origin = new URL(event.origin);
        } catch {
          return;
        }
        if (
          origin.protocol !== "https:" ||
          !(origin.hostname === "facebook.com" ||
            origin.hostname.endsWith(".facebook.com"))
        ) return;
        let eventData;
        try {
          eventData = typeof event.data === "string"
            ? JSON.parse(event.data)
            : event.data;
        } catch {
          return;
        }
        if (eventData?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (["CANCEL", "ERROR"].includes(eventData.event)) {
          stop(new Error("signup_incomplete"));
          return;
        }
        if (
          !["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"].includes(
            eventData.event,
          )
        ) return;
        const data = eventData.data;
        if (!data?.phone_number_id || !data.waba_id) {
          stop(new Error("signup_incomplete"));
          return;
        }
        session = {
          phoneId: String(data.phone_number_id),
          wabaId: String(data.waba_id),
          businessId: data.business_id ? String(data.business_id) : undefined,
          coexistence:
            eventData.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
        };
        if (code) stop();
      }
      window.addEventListener("message", onMessage);
      try {
        sdk.login((response) => {
          code = response?.authResponse?.code;
          if (!code) {
            stop(new Error("signup_incomplete"));
            return;
          }
          if (session) stop();
          else {redeem = window.setTimeout(() =>
              stop(new Error("signup_incomplete")), 5000);}
        }, {
          config_id: config.configId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            setup: {},
            ...(preferCoexistence
              ? {
                featureType: "whatsapp_business_app_onboarding",
                sessionInfoVersion: "3",
              }
              : {}),
          },
        });
      } catch {
        stop(new Error("signup_unavailable"));
      }
    },
  );
}
