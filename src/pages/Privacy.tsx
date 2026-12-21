import { Link } from "react-router-dom";
export function Privacy() {
  return (
    <main className="privacy-page">
      <Link className="text-button" to="/">
        ← Form & Fuel
      </Link>
      <p className="eyebrow">CLEAR BY DESIGN</p>
      <h1>Your data, explained.</h1>
      <p>
        Form & Fuel stores the health and fitness records you choose to enter:
        meals, recipes, body measurements, weight, water, plans, completed
        sessions, profile settings, and imported wellness and activities. Every
        private record belongs to a verified account.
      </p>
      <h2>Where it goes</h2>
      <p>
        Your optional profile photo is resized before saving and stored with
        your private profile in Cloudflare D1. It is included in your data
        export and removed with your account. It is not sent to the food AI
        provider. Remove it from Profile and save to delete the current photo.
      </p>
      <p>
        Cloudflare hosts the website, server functions and D1 database. Better
        Auth manages authentication in that database, including secure password
        hashes and expiring sessions. Resend receives your email address and
        verification or password-reset messages for delivery. Provider
        operational logs may include technical request information; the app does
        not deliberately log meal contents or integration keys.
      </p>
      <p>
        When you explicitly request an enabled AI feature, Groq receives the
        information needed for that request: your meal description and relevant
        dietary preferences, recipe captions you submit for import, a fueling
        question with your targets, logged totals, preferences and allergies, or
        a bounded selection of recent records for a weekly review. AI is
        optional. Responses are estimates, and reviews are temporary. There is
        no automatic paid-provider fallback. Review{" "}
        <a href="https://console.groq.com/docs/your-data">
          Groq’s current data-handling documentation
        </a>
        ; inference is generally not retained, but abuse-related exceptions and
        account settings apply.
      </p>
      <h2>Fueling and voice entry</h2>
      <p>
        Voice entry uses your browser’s speech recognition service, which may
        process audio remotely. Form &amp; Fuel receives the transcript and does
        not store voice recordings.
      </p>
      <p>
        When you request a public TikTok caption, Form &amp; Fuel sends the
        video link to TikTok. You can paste the caption yourself instead. Meal
        plans, day types, and grocery checks are stored with your account.
      </p>
      <h2>Your wearable connection</h2>
      <p>
        Home saves manual check-ins privately with your account. For a mapped
        activity it requests the track from Intervals.icu and displays a
        simplified outline. Asking the AI Team sends your question and the
        displayed summary to Groq only after confirmation. It excludes GPS
        coordinates.
      </p>
      <p>
        You may connect your own Intervals.icu account. Its API key is encrypted
        using AES-GCM with an application-level key outside D1. The API key is
        never returned after saving. Only read requests are made upstream. This
        application does not connect directly to your strap, request your Zepp
        password, or force a fresh Zepp upload. Disconnecting deletes
        credentials and stops future syncing; you choose whether to retain or
        delete imported records.
      </p>
      <h2>Export and deletion</h2>
      <p>
        Settings provides an authenticated JSON export. Account deletion removes
        active application records and sessions, including encrypted integration
        credentials. Provider-managed backups and operational records can remain
        for their actual retention windows; deletion is not a promise to erase
        all historical provider backups instantly. No unsupported
        regulatory-compliance claim is made.
      </p>
      <h2>Browser storage and the demo</h2>
      <p>
        When you choose Google sign-in, Google shares your basic profile and
        verified email address to identify your account. Meal, workout and
        health records remain in the application database. Google OAuth tokens
        stored by the app are encrypted. The Android app opens this same service
        using a supported browser.
      </p>
      <p>
        The browser stores a session cookie and your theme preference. The
        service worker caches only public static application assets, never API
        responses. Unfinished workout drafts, including sets and notes, are
        stored in this browser for your account. They stay on this device until
        you complete or discard them, sign out, delete your account here, or
        clear site data. On shared devices, sign out before leaving. Only
        completed sessions sync to the server and appear in your export.
      </p>
      <p>
        Offline mode does not queue or synchronize private edits. The public
        demo uses bundled fictional data and temporary tab storage. It does not
        access accounts, integrations, or production AI.
      </p>
      <h2>Health decisions</h2>
      <p>
        This is a personal tracking tool. It does not diagnose conditions,
        guarantee food-allergen safety, or establish causation. Review AI
        estimates and seek qualified advice for medical decisions.
      </p>
      <p>
        Security reports: see SECURITY.md in the public source repository. Do
        not include passwords, keys, or health records in a public issue.
      </p>
    </main>
  );
}
