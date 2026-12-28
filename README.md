# Lift Log
Workout tracker that installs to a phone's Home Screen. Plain HTML, CSS and JavaScript with no build step.

- `app.js` screens and actions, `logic.js` pure rules, `store.js` saving (IndexedDB on the device), `library.js` built-in exercises, `sw.js` offline copy.
- Run: `python3 -m http.server 5185`, then http://localhost:5185. Add `?sw` to test offline on localhost.
- Test: `npm test`
- **When publishing a change, raise `VERSION` in `sw.js`**, or phones keep the old copy.
- **Keep the same web address.** Saved workouts belong to the address, so a new address starts empty (move data with Settings > Save a backup / Restore).
