// Telefonen får sin egen anonyme bruker én gang. Den er nøkkelen til koblingen med familien, og skal aldri byttes ut ved et uhell.
// Er nettet borte når innloggingen skal fornyes, svarer biblioteket «ingen innlogging» sammen med en feil.
// Da skal vi vente og prøve igjen, ikke lage en ny bruker. En ny lages bare når telefonen virkelig ikke har noen.
export function makeSession(auth, isBackground = () => false) {
  let signing = null;
  const has = async () => {
    const { data, error } = await auth.getSession();
    if (data?.session) return true;
    if (error) throw error;
    return false;
  };
  return async () => {
    if (await has()) return;
    if (isBackground()) throw new Error('ingen_innlogging_i_bakgrunnen'); // låst telefon kan skjule det som er lagret
    signing ??= (async () => {
      if (await has()) return; // en annen kan ha rukket det først
      const { error } = await auth.signInAnonymously();
      if (error) throw error;
    })().finally(() => { signing = null; });
    await signing;
  };
}
