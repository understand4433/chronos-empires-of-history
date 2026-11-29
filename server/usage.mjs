function ledger(store) {
  const u = store.pref("usage", { calls: 0, cloud: 0, tokens: 0 });
  // Before this format the reserve included all historical estimates.
  if (!u.holds) {
    u.spentUSD = (u.spentUSD || 0) + (u.reservedUSD || 0);
    u.holds = {};
  }
  for (const [id, h] of Object.entries(u.holds)) {
    try {
      process.kill(h.pid, 0);
    } catch (e) {
      if (e.code === "ESRCH") {
        u.spentUSD += h.amount;
        delete u.holds[id];
      }
    }
  }
  u.reservedUSD = Object.values(u.holds).reduce((n, h) => n + h.amount, 0);
  return u;
}
export function readUsage(store) {
  const { holds, ...visible } = ledger(store);
  return visible;
}
export function updateUsage(store, mutate) {
  const write = () => {
    const u = ledger(store);
    mutate(u);
    u.reservedUSD = Object.values(u.holds).reduce((n, h) => n + h.amount, 0);
    store.setPref("usage", u);
  };
  if (store.transaction) store.transaction(write);
  else write();
}
