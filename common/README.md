# common

`store.js` and `lock.css` are used by the `japan`, `surf-city` and `italy` pages. They read an app's data from a private repository, save changes back, keep a copy on the device for when there's no signal, and show the unlock screen. How saving works is described at the top of `store.js`.

A change here affects every page that uses it. The pages also list these files in their `sw.js`.
