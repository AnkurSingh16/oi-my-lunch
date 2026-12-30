# Turning on the leaderboard

About 15 minutes, once. Use the free **Spark** plan throughout. It has no payment card, so it cannot send a bill. Never choose "Upgrade" or "Blaze".

## 1. Create the project
1. Open https://console.firebase.google.com and sign in with Google.
2. Create a project called `oi-my-lunch`. Turn **Google Analytics off**, because the privacy page says the game has no tracking.

## 2. Create the database
1. Go to **Databases & Storage > Firestore** and create a database.
2. Choose **Standard edition**, keep the ID `(default)`, and pick **Sydney (australia-southeast1)**. The location cannot be changed later.
3. Choose **production mode**.
4. Open the **Rules** tab, replace everything there with the contents of [`firebase/firestore.rules`](../firebase/firestore.rules), and publish. This is what stops players changing each other's scores.

## 3. Turn on Google login
1. Go to **Security > Authentication** and start it.
2. In **Sign-in method**, enable **Google**.
3. It asks for a support email. **Players may see this address on Google's login screen**, so use one you are happy to make public. To keep a personal address private, create a free [Google Group](https://groups.google.com) with the same account and pick its address instead. Let anyone post to the group, but let only members read it.

## 4. Turn on GitHub login
1. In **Sign-in method**, enable **GitHub**. Copy the callback address it shows, which ends in `/__/auth/handler`.
2. Open https://github.com/settings/applications/new and enter:
   - Application name: `Oi! My Lunch`
   - Homepage URL: `https://ankursingh16.github.io/oi-my-lunch/`
   - Authorization callback URL: the address you copied
3. Register it and generate a client secret. Paste the client ID and secret into Firebase and save. **Never put the secret in the code, an issue or a chat.**

## 5. Allow the game's web address
In **Authentication > Settings > Authorized domains**, add `ankursingh16.github.io`.

## 6. Connect the game
1. In **Project settings > Your apps**, add a **Web** app called `Oi! My Lunch`. Leave Firebase Hosting unticked.
2. Copy the `firebaseConfig` block. It is public by design and holds no password.
3. Put it in `game/js/config.js` as the value of `firebase`, in place of `null`.
