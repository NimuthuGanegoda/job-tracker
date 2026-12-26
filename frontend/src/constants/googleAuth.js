export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

// Each deployment must supply its own OAuth client, so the Google button only
// renders when one is present.
export const isGoogleAuthEnabled = Boolean(googleClientId);
