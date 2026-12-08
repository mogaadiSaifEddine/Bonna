# Bonna product gap review: what's missing compared with competitors

Date: 8 December 2026. This compares the app's code with the competitor research in [Bonna QR menu market Tunisia.md](Bonna%20QR%20menu%20market%20Tunisia.md) and the notes under [research_notes/](../research_notes/).

**Short version:** Bonna's feature set is already competitive. The things holding it back are **how a restaurant gets started**, **ordering details cafés need every day**, and **proving to owners that it pays off**.

## Where Bonna is already ahead

- **Print and digital together.** Product catalogue, design briefs, proof approval, production sheets and payment receipts. No Tunisian competitor sells designed print alongside the menu.
- **Six menu languages** (FR/AR/EN/DE/IT/RU, with right-to-left Arabic). Digital Menu has 5 and Qikby has 5.
- **An order system built for cash venues:** table tabs, takeaway, a staff board with sound alerts, call-waiter and ask-for-the-bill, order comments, and table QR codes that rotate so they can't be reused from outside. Competitors' websites don't mention rotating codes or pickup alerts.
- **Extras around the menu:** short links with scan counts, a QR designer, NFC tags, a Wi-Fi QR, links straight to Google reviews, a design studio, daily specials and a photo gallery.
- **Pricing is in the right range.** It's 15, 30 and 50 TND a month ([settings-defaults.ts](../src/lib/settings-defaults.ts)). Ordering at 50 TND sits between Digital Menu (39), QonnectQR (43) and Tawelti (59).

## What's missing, most important first

### 1. Owners can't sign up and try it themselves

Only an admin or designer can create a restaurant (`createRestaurant` in [subscriptions.ts](../src/server/actions/subscriptions.ts)). There's no free trial, and no public page showing the menu-plan prices. Tawelti, QonnectQR and Menu Tiger all offer a 14-day trial. Every sale currently needs a person from the team.

**Do:** add self-serve sign-up, a 14-day trial (including ordering, so owners see the board working) and a public pricing page. Keep WhatsApp as the human backup.

### 2. Menu items have no options or extras

`menu_items` has a price and tags but nothing like size, extras, "no sugar" or how meat is cooked ([schema.ts](../src/db/schema.ts)). In a café, nearly every order has one of these. Right now they end up in a free-text note, which staff then have to read and price by hand.

**Do:** add option groups (single choice or multiple, each with a price change) and recalculate their price on the server, as is already done for items.

### 3. Owners have no stats

The only number owners see is weekly scans in the links table. They can't see orders per day, average ticket, best-selling items or busy hours. Tawelti and QonnectQR both advertise statistics. The market report says owners won't believe imported "+15% ticket" claims, so this is how Bonna shows them it works.

**Do:** add a simple dashboard on the restaurant page: scans, orders, average ticket, top items and order trends.

### 4. New orders can be missed

The staff board checks for orders every 5 seconds, but only while the page is open. There's no web app manifest, no push notifications and no WhatsApp or SMS fallback. If the tablet goes to sleep or the tab gets closed, the order sits there. With many venues hit by power cuts, this is a real risk to trust.

**Do:** make the board installable as an app with push notifications, and send an owner alert if an order stays unaccepted for more than about 2 minutes.

### 5. Staff can't enter orders, and there are no staff logins

Waiters can't take an order for a customer who doesn't scan the code. Digital Menu sells exactly this as its "Serveur" plan at 29 TND, and Qikby's Café plan does the same. Also, Orders v1 means the owner's own account is logged in on a shared tablet.

**Do:** add staff accounts with limited permissions and a "new order" button on the board.

### 6. Nothing links up with the cash register

Certified cash registers have been mandatory since November 2025 for some venues and since July 2026 for others. Today Bonna has no printed ticket and no export a cashier could use.

**Do:** add a printable kitchen or cashier ticket (a thermal-printer layout is enough). Don't claim fiscal compliance until it's been checked with the tax authority.

### 7. Translation is all manual

There's no automatic translation. Six languages are only useful if owners actually fill them in.

**Do:** add one-click AI translation of the menu with a review step. This turns the language advantage into something owners actually get.

### 8. No suggested add-ons

Prompts like "add a drink?" or "often ordered with…" are the cheapest way to raise the average ticket, and they work fine with cash.

## Lower priority

Competitors have these, but they don't decide sales.

- **Loyalty or stamp card:** Tawelti, Scaniha and Qikby have one. Can come later.
- **Allergen list:** tags cover vegan, gluten-free and halal, but European tourists expect the 14 standard allergens. Worth adding for resort areas.
- **Reservations:** only Qikby offers them. Skip for now.
- **Online payment** (Konnect/Flouci): correctly left out of v1. Watch how fast mobile payment grows.

## Product and sales changes (not code)

- **Basic plan:** at 15 TND it's a PDF menu the owner can't edit. Digital Menu's 19 TND Light plan is a proper structured menu. Make Basic a structured menu (Bonna can still do the edits) so the cheapest plan doesn't look weaker than theirs.
- **Lead with the bundle:** printed menu, table stands, QR/NFC codes, translated digital menu and installation, sold over WhatsApp, starting with cafés in Hammamet, Djerba, Sousse and Monastir. No competitor sells that complete package.
- **Fill the research gaps:** pose as a customer with the top five local competitors to check whether they really lack rotating codes and pickup alerts, and interview 20–30 owners before fixing the price list.

## If only three things get done

1. **Self-serve trial** (item 1)
2. **Item options** (item 2)
3. **Missed-order alerts** (item 4)

These are what stop a café from signing up or from staying.
