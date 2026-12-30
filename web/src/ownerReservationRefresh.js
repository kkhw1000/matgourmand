export function createOwnerReservationRefresh({ load, onRefreshing, onSuccess, onError }) {
  let request = null;
  let disposed = false;
  let revision = 0;
  let mutations = 0;
  let pending = false;

  function refresh() {
    if (disposed) return;
    if (mutations) {
      pending = true;
      return;
    }
    if (request) return request.promise;

    pending = false;
    const controller = new AbortController();
    const startedRevision = revision;
    onRefreshing(true);
    const promise = Promise.resolve()
      .then(() => load(controller.signal))
      .then(rows => {
        if (!disposed && startedRevision === revision) onSuccess(rows);
      })
      .catch(error => {
        if (!disposed && startedRevision === revision) onError(error);
      })
      .finally(() => {
        request = null;
        if (disposed) return;
        if (pending && !mutations) refresh();
        else onRefreshing(false);
      });
    request = { controller, promise };
    return promise;
  }

  function invalidate() {
    revision++;
    pending = true;
    return refresh();
  }

  function beginMutation() {
    mutations++;
    revision++;
    return () => {
      mutations--;
      invalidate();
    };
  }

  function dispose() {
    disposed = true;
    request?.controller.abort();
  }

  return { refresh, invalidate, beginMutation, dispose };
}
