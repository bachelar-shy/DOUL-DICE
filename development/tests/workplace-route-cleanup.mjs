export function isExpectedRouteTeardownCancellation(error, { tearingDown, transportCancellationCode }) {
  if (!tearingDown) return false;
  return error?.code === transportCancellationCode ||
    /Target page, context or browser has been closed|Route is already handled!/.test(String(error?.message));
}
