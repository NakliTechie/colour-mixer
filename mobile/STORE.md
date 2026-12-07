# Shipping Colour Mixer to the App Store and Play Store

Everything the two store listings need, plus the account steps only Chirag can do.
Price: **$1.99, paid once, up front.** No in-app purchases and no subscription.

## Where the build stands

| Piece | State |
|---|---|
| iOS app | Builds and runs. Verified on an iPhone simulator: renders, tour runs, native photo picker loads a photo into photo-match. |
| Android app | Project generated with the same web app and plugins. Debug build run; see the session report for the result. |
| Offline | The app makes no network requests. The QR generator is now local (`vendor/qrcode.js`, MIT), which removed the last one. |
| Native parts | System photo picker and camera, share sheet, save a recipe card, AirPrint and Android printing, haptics, external links open in the system browser. |

## Price and what each store takes

| | Apple | Google |
|---|---|---|
| Price point | $1.99 is a standard tier | $1.99 set directly |
| Their cut | 15% under the Small Business Program (first $1M), otherwise 30% | 15% on the first $1M a year |
| You must enrol | Yes, Small Business Program is an opt-in — do it, or Apple takes 30% | Automatic |
| Net per sale | about $1.69 at 15% | about $1.69 at 15% |

India and other markets get their own local price, which the store sets from the $1.99 tier unless
you override it per country.

## Store status (7 Dec 2026)

**Builds.** iOS: Release archive exported and signed for the App Store (`App.ipa`, 1.9 MB, profile
"Colour Mixer App Store", certificate "Apple Distribution: Chirag Patnaik"). Android: signed release
bundle, version 1 (1.0), upload key `~/Code/infra/secrets/colour-mixer-android.keystore` (alias
`upload`, password in the `.password` file beside it). Build a signed release with
`CM_UPLOAD_KEYSTORE=<keystore> CM_UPLOAD_PASSWORD_FILE=<password file> ./gradlew bundleRelease`.
Build outputs live on `/Volumes/Models2/build/colour-mixer/`.

**Google Play.** Personal account "Chirag Patnaik" (id 4806706305537615453), reached through the third Google
login in Chrome Beta (`/console/u/2/`). App "Colour Mixer" created as a paid app (app id
4974758687491738419). Done: store listing text, icon, feature graphic, 5 phone screenshots,
category Art & design, privacy policy, ads (none), sign-in (none), target age 13+, data safety (no
data collected), advertising ID (no), government (no), financial (none), health (none), EU trader
status (applies). Closed test track "Alpha" has a draft release with bundle 1 (1.0).
Still open:

1. Payments profile. Play refuses a paid price until one exists (needs bank and tax details).
2. Content rating questionnaire: needs an email address that IARC and rating bodies may see.
3. Store contact email (shown publicly on the listing).
4. 12 testers for the closed test, then 14 days, then the production application.

**App Store.** App "Colour Mixer" (Apple id 6843964193, SKU `colour-mixer-ios`, en-GB) submitted
for review on 7 Dec 2026 with build 1 (1.0); state Waiting for Review, release automatic after
approval. Done: subtitle, description, keywords, support and privacy URLs, categories Graphics &
Design and Education, age rating with no objectionable content, price $1.99 (proceeds $1.69), all
territories except China mainland (needs an ICP filing and a security assessment), privacy label
"Data Not Collected" (published), 5 iPhone 6.9" and 5 iPad 13" screenshots, review notes.
Still open:

1. Paid Apps Agreement shows "New": update the legal entity, sign it, add bank and tax details.
   Apple does not sell the app until it is active.
2. EU trader status (Digital Services Act) under Business, Compliance Requirements.
3. Small Business Program enrolment, for the 15% rate.

## Listing copy

**Name:** Colour Mixer
**Subtitle (Apple, 30 chars):** Plan paint mixes before you
**Short description (Google, 80 chars):** Plan watercolour, gouache, acrylic, oil and ink mixes before you touch the paint.

**Description:**

> Colour Mixer plans a paint mix before you commit any pigment to paper.
>
> Pick your medium — watercolour, gouache, acrylic, oil or ink — choose paints from your own palette,
> and the app predicts what the mix will actually look like. It uses Kubelka–Munk pigment mixing, the
> model used for real paint, not the screen-light blending most colour tools use. Blue and yellow make
> green here, the way they do in the pan.
>
> What you get:
>
> - Five mediums, each with the controls that medium needs: water for washes, white, black and body
>   for opaque paint.
> - About 3,700 paints from 62 brand lines, searchable by name or pigment, with a cross-brand
>   dupe finder that tells you which tube from another maker is closest.
> - Tints, tones and shades: three ladders off your current mix, toward white, toward the complement,
>   toward black. Tap any step to load it.
> - Mixing decks: themed recipe cards, every ratio between two paints, the full palette mixing chart,
>   and reverse mixing that works out a recipe for a colour you point at.
> - Sample a colour from a photo you take or already have, then plan a mix to match it.
> - A mud score that warns you before a mix goes grey, a hue wheel with harmony rings, and a light
>   preview for how a mix shifts under different light.
> - Print a mixing chart or a deck sheet to work from at the easel.
> - Recipe cards you can save or share.
>
> Everything runs on your device. No account, no sign-in, no tracking, and no internet connection
> needed — the whole paint library and the mixing engine are in the app.
>
> Tube colours are planning approximations, not certified matches. Real paint varies by maker, binder
> and batch, and that is part of the craft.

**Keywords (Apple, 100 chars):**
`paint,watercolour,gouache,acrylic,oil,pigment,palette,mixing,colour,artist,art,swatch,chart`

**Category:** Apple — Graphics & Design (secondary: Education). Google — Art & Design.

**Age rating:** 4+ / Everyone. No objectionable content, no user-generated content, no ads.

**Privacy labels — on both stores, declare no data collected.** That is accurate: the app collects
nothing and sends nothing. Photo and camera access is on-device use, not collection.

**Privacy policy URL:** `https://mixer.naklitechie.com/privacy.html` — written and in the repo at
`privacy.html`; it goes live with the next deploy. The contact address in it is
`support@naklitechie.com`, which Cloudflare Email Routing forwards to Chirag's Gmail.

**Support URL:** `https://mixer.naklitechie.com/`

## Screenshots

Both stores want phone screenshots; Apple also wants a 6.9-inch set, and iPad shots if the app is
sold for iPad. Six that tell the story:

1. The mixer with a two-paint mix on the bench and the predicted swatch.
2. Tints, tones and shades ladders.
3. The paint library with the dupe finder open.
4. A mixing deck — the whole-palette chart.
5. Photo match with a colour sampled and a recipe suggested.
6. The hue wheel with harmony rings and the mud score.

## Two things to decide, because they are judgment and not facts

**Apple guideline 4.2, minimum functionality.** Apple rejects apps that are only a website in a
wrapper. This one has a reasonable case — it works fully offline, it holds a 3,700-paint library and
a pigment engine locally, and it uses the camera, the photo library, the share sheet, printing and
haptics. The risk is not zero, and a rejection under 4.2 would be answered by pointing at exactly
those things. Worth knowing before you submit rather than after.

**The same app is free on the web.** `mixer.naklitechie.com` runs the identical tool at no cost.
That is allowed on both stores, but a buyer may find it, and it weakens the case for paying. Three
honest ways to go: leave both and let the app sell on being offline and native; hold a feature or two
for the app; or thin the web version to a taster. This is a product call, not a technical one.

## Hue & Cry

Not in this build. It has no local folder, so it is a separate piece of work — either its own listing
or a second screen in this app.
