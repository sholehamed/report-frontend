// Replaced only by the explicit Angular mock configuration.
export const mockIdentityEnabled: boolean = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
