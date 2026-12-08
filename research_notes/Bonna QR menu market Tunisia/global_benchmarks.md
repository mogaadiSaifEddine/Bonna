# Global QR menu / order-at-table benchmarks (for Bonna, Tunisia)

Research date: 2026-12-08. About 12 tool calls. Coverage is partial: Toast, Lightspeed, Waiterio, Glop, Menubly, Menulux, FineDine, Bbot and Orderin were not researched in depth (see Gaps).

## Vendor pricing, features, and segment

### Takeaway
Pricing models fall into three groups. Cheap SaaS tiers with 0% commission and order caps (Menu Tiger, $0-$119). Mid-market flat SaaS at $150-$500 per month (Popmenu, Owner, Sunday, Flipdish). Transaction-fee models (Sunday, Qlub, Flipdish). No source reviewed lists a tourist-market or cash-heavy tier. The closest fit to Bonna's price point is Menu Tiger's tiering by order volume.

### Cited Findings
- Menu Tiger monthly prices are Free $0 (75 orders per month, 1 store), Regular $17 (500 orders, 2 stores), Advanced $46 (2,000 orders, 5 stores, kitchen display), and Premium $119 (unlimited orders and stores, POS included). A POS add-on costs $30 per month on lower tiers. Yearly billing saves 15%. It claims 0% commission versus 15-30% for aggregators (vendor marketing claim). Multi-language menu translation is listed, but per-plan availability is unclear. WhatsApp is not mentioned. — [Menu Tiger pricing](https://www.menutiger.com/pricing)
- Menu Tiger plans come with a 14-day trial; a Menu Tiger blog figure of the same tiers is corroborated by the vendor page — [Menu Tiger search listing](https://www.menutiger.com/blog/qr-code-menu-price)
- Sunday (pay at table) UK pricing lists £149 per month (Standard) and £199 (Premium), both with pay at table and tips — [Sunday UK pricing](https://sundayapp.com/en-gb/pricing/). In 2021 it was described as having no subscription and a processing fee of about 0.5% (some cases 0.5-2%, capped for large bills) — [Fintech Futures](https://www.fintechfutures.com/paytech/hospitality-payment-app-sunday-raises-record-20m-seed-round-for-europe). Some venues pass on diner "checkout fees" of £1.99-£2.99 — [Yahoo News](https://uk.news.yahoo.com/fury-restaurant-encourages-diners-pay-185633848.html). The exact current fee schedule was not found.
- Popmenu runs from about $179 per month (Starter) to $499 (Premier), or $159-$449 on annual prepay (per G2-linked comparison data; sources conflict, one lists $149). Online ordering may be an extra add-on. Targets US restaurants, with menu, website and marketing. — [Popmenu pricing](https://get.popmenu.com/pricing); [Owner vs Popmenu](https://www.getsauce.com/post/owner-com-vs-popmenu)
- Owner.com offers $499 per month flat with 0% fee, or $249 per month plus 5% per order. It has no free trial and month-to-month terms. Targets US independents with websites, online ordering and marketing. — [Owner pricing](https://owner.com/pricing); [G2](https://www.g2.com/products/owner-com/pricing)
- Flipdish pricing sources disagree. Software Advice says 7% of order value (scaled by volume) plus 2.5% card processing. Subscription listings say from about $99 per month. A competitor blog says flat monthly fees, with extra costs for hardware, processing and early termination. — [Software Advice](https://www.softwareadvice.com/retail/flipdish-profile); [GetSauce](https://www.getsauce.com/post/flipdish-pricing-fees)
- Toast: commission-free online ordering, paid via subscription. Toast and Square are estimated at $60-$200+ per month plus processing, from a competitor's marketing page, not verified. — [Toast blog](https://pos.toasttab.com/blog/food-delivery-fees-and-commissions); [Menujo](https://menujo.pages.dev/compare/flipdish-alternative)
- Qlub (UAE) supplies a QR per table for pay at table. It is a Foodics Marketplace integration; payments show in the Qlub dashboard but not in Foodics Cashier, so staff close orders manually. Serves about 1,000 venues (2022 figure). Raised $30M in 2025 (low-reliability blog). No public pricing found. Foodics serves over 35% of outlets in KSA (2022 press release) and includes QR ordering in Foodics Online. — [Foodics help](https://help.foodics.com/hc/en-us/articles/11636164229916-Qlub); [Foodics press](https://www.foodics.com/press/foodics-partners-with-qlub-to-bring-fastest-table-self-checkout-experience-to-its-dine-in-restaurants/); [Allblogthings](https://www.allblogthings.com/2025/07/uae-startup-qlub-secures-30-million-to-broaden-its-qr-payment-network.html)
- TheFork Manager: fixed monthly fee (about €39 on one listing, $89 on another) plus per-cover commission for marketplace bookings. Zenchef: no booking commission, and a 3-months-free promo ran through 30 November (likely expired). Both are reservation-focused, not QR ordering. — [Capterra TheFork](https://www.capterra.com/p/10036136/TheFork-Manager/pricing/); [Zenchef plans](https://www.zenchef.com/plans); [ResDiary](https://resdiary.com/blog/how-much-does-a-restaurant-reservation-system-cost)
- Regional alternatives exist: TAPn'GO (PayTabs) is live in Egypt with Morocco "coming soon"; eMenu targets the Arab world. No TND, MAD or EGP pricing found. — [PayTabs](https://support.paytabs.com/en/support/solutions/articles/60001485432-what-is-tapn-go-); [vc4a](https://vc4a.com/ventures/e-menu/?lang=ar)
- WhatsApp is used by some small vendors as the order-confirmation channel (Fiverr listings, Whatfoodsmenu). Low-reliability sources. — [Slashdot](https://slashdot.org/software/p/Whatfoodsmenu)

### Inferences
- Menu Tiger's order-capped tiers ($0, $17, $46) are the most direct global price benchmark for Bonna. Order-volume tiers align cost with value and avoid commission.
- Pay at table via card is a transaction-fee product. It is of limited use in a cash-heavy market, and diner-facing fees caused backlash. Bonna should treat cash or pay-at-counter as a first-class flow.
- Flat $150-$500 per month US pricing is far above plausible Tunisian willingness to pay, so the monthly price should be set locally, not copied.

### Gaps
- Not found: current Lightspeed Order Anywhere, Toast QR, Square Online, Waiterio, Glop, Menubly, Menulux, FineDine, Bbot and Orderin pricing and features. Search results did not return them. Orderin existence is unconfirmed.
- Per-vendor feature matrix (allergens, SMS/push/WhatsApp pickup notifications, split bill, offline mode) was not verified from vendor pages.
- Qlub and Foodics QR pricing is not public.

## Features that measurably increase average ticket or turnover

### Takeaway
Vendor case studies report check lifts of roughly 9-30% for QR order-and-pay, driven by open tabs, easier add-ons and tipping prompts. All figures are self-reported and uncontrolled.

### Cited Findings
- Loro reported +30% average dine-in check, +31% average tip and +22% tip attachment after QR order and pay (DoorDash Tableside Order & Pay case study, vendor-published). — [DoorDash Loro](https://merchants.doordash.com/en-au/blog/success-story-loro)
- Curry Up Now (16 locations) reported +15% average check and +47% tip size versus non-QR dine-in. — [DoorDash Curry Up Now](https://merchants.doordash.com/en-us/blog/success-story-curry-up-now)
- Square says businesses see on average +35% sales in the first 30 days of Self-Serve QR Ordering, and +42% average ticket with open tabs enabled (vendor claim). — [Square](https://squareup.com/us/en/townsquare/qr-code-ordering-system-ticket-size)
- ChowNow reports +9% check size versus traditional dine-in, the most conservative figure. — [ChowNow](https://get.chownow.com/blog/qr-code-ordering-restaurants/)
- Sunday's blog "Cozy Bistro +15%" is an illustrative scenario, not a real case. Its NRA "up to 20% higher" claim could not be verified. Do not cite. — [Sunday](https://sundayapp.com/?p=112018)
- Counter-example: one restaurant group saw a 10% drop in check average because diners did not scroll through all menu options. — [PYMNTS](https://www.pymnts.com/restaurant-technology/2024/restaurants-reintroduce-paper-menus-amid-customer-complaints-about-qr-codes/)

### Inferences
- The levers behind the lifts are open tabs (reorder without waiting for staff), suggested add-ons and tip prompts. These cost little to build and work with cash settlement, except tips.
- The tip uplift depends on card payment and is mostly irrelevant for Bonna.
- Photos and recommendations are plausible but no published controlled data was found in this research.

### Gaps
- No independent (non-vendor) study of photos, recommendations or table turnover was found. No turnover-time data found.

## Complaints about QR menus

### Takeaway
Complaints are about usability, older and non-smartphone diners, privacy, ambiance and hidden fees. Most press coverage is 2022-2024, so it is dated; no 2025-2026 backlash coverage was found.

### Cited Findings
- Diners report cumbersome navigation, privacy and tracking concerns and a negative impact on ambiance. Some restaurants reintroduced paper menus. — [PYMNTS 2024](https://www.pymnts.com/restaurant-technology/2024/restaurants-reintroduce-paper-menus-amid-customer-complaints-about-qr-codes/); [Axios Twin Cities 2023](https://www.axios.com/local/twin-cities/2023/04/10/resturants-ditching-qr-codes-twin-cities); [PYMNTS 2022](https://www.pymnts.com/restaurant-technology/2022/many-restaurant-customers-feel-alienated-by-qr-code-menus/)
- Accessibility: older diners, people without capable phones and visually impaired users are excluded when paper disappears. A hybrid with paper available is the common recommendation. — [CTV News](https://ottawa.ctvnews.ca/restaurants-reintroducing-paper-menus-amid-qr-code-backlash-1.6913501)
- Pay-at-table fee backlash: a Shoreditch restaurant charged a £2.99 "checkout fee" plus service charge; reviewers also report double-tip prompts. — [Yahoo News](https://malaysia.news.yahoo.com/shoreditch-restaurant-faces-backlash-over-135752734.html); [Sunday Trustpilot](https://uk.trustpilot.com/review/sundayapp.com?page=3)
- Foodics-Qlub integration friction: staff must close the order manually in the POS. — [Foodics help](https://help.foodics.com/hc/en-us/articles/11636164229916-Qlub)

### Inferences
- For Bonna, keep a printed menu option (it is already the product), keep text-based accessible pages with large type and Arabic RTL, and avoid diner surcharges.

### Gaps
- Capterra and G2 owner-side complaints (setup, support, order caps) were not reviewed in detail. Waiter-job and cash-settlement concerns were not found.

## Failures, pivots and consolidation

### Takeaway
Heavy funding plus fast multi-country expansion hurt Sunday. The Mr Yum and me&u merger took a year of integration, then reached profitability and an OpenTable acquisition. Lesson: focus on few markets, and unit economics before scale.

### Cited Findings
- Sunday (July 2022): cut staff and exited Italy, Spain, Canada and Portugal (60% of its markets), keeping the US, UK and France (4,000+ restaurants), citing investor pressure on profitability. It had raised $24M seed plus $100M Series A (Coatue, DST). It launched about 16 months earlier. — [Restaurant Dive](https://www.restaurantdive.com/news/restaurant-payments-app-sunday-cuts-staff-exits-60-of-its-markets/627312)
- Mr Yum cut about 17% of its workforce early 2023 (per a news aggregator), then merged with me&u in September 2023 under the me&u brand (CEO Kim Teo). me&u later cut about 10% of staff about a year after the merger (undated aggregator report). — [SmartCompany](https://www.smartcompany.com.au/finance/meu-mr-yum-merger-brand-name-kim-teo-stevan-premutico/); [iTiger](https://itiger.com/news/2485220485)
- CEO Kim Teo (March 2026, self-reported) says year one was a large loss, 1,000+ venues were migrated to one platform, and the company was profitable by H2 2025. The lessons are integrate first, cut duplication, and do not shrink your way to survival. — [SmartCompany opinion](https://www.smartcompany.com.au/opinion/everyone-said-merging-mr-yum-meu-would-fail-what-actually-happened/). Note this article says there were no layoffs, which conflicts with the iTiger report of a 10% cut.
- 24 November 2026: OpenTable (Booking Holdings) announced a proposed acquisition of me&u, reported at $450M (from a co-founder's LinkedIn post, not a filing), closing expected H1 2027. Forbes reported a $22.9M loss in 2024. — [Morningstar/PR Newswire](https://www.morningstar.com/news/pr-newswire/20261124ny05833/opentable-announces-proposed-acquisition-of-australian-restaurant-technology-company-meu); [Dealroom](https://dealroom.co/news/175461-opentable-to-buy-australia-s-me-u-for-450m/)
- Qlub's model depends on restaurant volume, so churn immediately cuts revenue (third-party analysis). — [Wamda 2022](https://www.wamda.com/index.php/en/2022/08/restaurant-payment-startups-survive-market-slowdown-rise-food-costs)

### Inferences
- Winners attach QR ordering to booking, POS or a marketplace (OpenTable, Foodics). A standalone QR vendor is a feature, not a moat, so Bonna should differentiate on local fit (Arabic, French, cash, WhatsApp, printed menus).

### Gaps
- Not covered: Menu Tiger, Flipdish or others' failures. Exact Mr Yum and me&u layoff dates unconfirmed. The earlier Tigran Sloyan connection to Sunday was not confirmed and is not used here.
