# Spec: Sign-in and users

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

Everyone on the team signs in with their own email and password, and everyone can do everything (`DEC11`). The user menu, where a person signs out, is in [shell](shell.md) (`SH8`). How the app runs locally and on Render is in [hosting](hosting.md).

## Signed out

- `AU1` Signed out, every page shows the sign-in screen at its own address, and nothing else of the app: no sidebar, no top bar and no shortcuts. Signing in opens the page that was asked for. Every API route except the open ones refuses (`A17`).
- `AU2` **The sign-in screen**: on the page background, one rounded panel in the middle of the window, holding the wordmark, "Sign in" in Instrument Serif, the **Email** and **Password** fields, and a Sea Green **Sign in** button with Midnight text. Under the button, in quiet text: "No account? Ask whoever runs Accountable to add you." Enter submits. A sign-in already under way isn't started again, and the button reads "Signing in" meanwhile. Both fields are required, with the message beside the field (`F-GEN1`). The messages:
  - Wrong email or password: "That email and password don't match." The password is cleared and takes the focus.
  - Too many tries: "Too many attempts. Wait a minute and try again."
  - The sign-in service can't be reached: "Couldn't reach the sign-in service. Check your connection and try again."

  The screen follows the theme (`SH6`) and meets the same contrast and keyboard bars as every other screen (`QB4`, `QB5`).

## A session

- `AU3` A session lasts in this browser, across reloads, new tabs and restarts, until the person signs out. The token is renewed in the background before it expires, so nobody is signed out while they work. If it can't be renewed, or the API refuses it, the sign-in screen shows with "Your session has ended. Sign in again." Anything typed in an open dialog is lost.
- `AU4` **Sign out**, in the user menu (`SH8`), ends the session in this browser. It also clears every record the browser holds in memory, then shows the sign-in screen with "You've signed out." Other browsers stay signed in.

## People

- `AU5` People are added and removed in Supabase's dashboard. There is no sign-up page, and sign-ups are turned off in Supabase. The first time the backend sees a valid token for someone it doesn't know, it adds them to the users table with their Supabase id, email and name. The name is the Display name set in Supabase's dashboard, or the part of the email before the `@` if there isn't one. It is brought up to date from the token whenever it changes. A person removed in Supabase can't sign in again, and the records they added still show their name.
- `AU6` **Local sign-in.** On a developer's computer and in the tests, sign-in never touches Supabase. The backend signs people in itself, against three made-up teammates in the local database: Sam Patel (`sam@example.com`), Jo Chen (`jo@example.com`) and Alex Rivera (`alex@example.com`), all with the password `accountable`. No real person's password is involved. The sign-in screen looks and behaves the same. The shared app never offers local sign-in (`RUN4`).

## The token check

- `AU7` The browser holds only Supabase's address and publishable key, which the backend gives it (`A20`), and signs in with Supabase directly. It sends the session token with every API request. The backend checks the token on every request except the open ones. The signature must match Supabase's published keys, the token must not have expired, and it must have been issued by this Supabase project to a signed-in user. The backend takes the person from the token and from nothing else the request says. A token from local sign-in is accepted only in local mode, and a Supabase token only when the app runs against Supabase.

## Who added it

- `AU8` Each organization, contact and deal page shows, under its header in quiet text, who added the record and when: "Added by Sam Patel on 8 Dec 2026". Once someone has changed it since, the line goes on: "Last changed by Jo Chen on 9 Dec 2026". The time is the hover text. Each timeline entry and each Recent activity row names who added it (`TL2`, `D7`). A person always shows under their current name, so a renamed person's records show the new name.
