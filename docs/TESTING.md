# Notes for testing (paste into Canvas)

**App:** https://revia-aui.vercel.app
**Status board:** https://revia-aui.vercel.app/status. Public, no login.

**Please use test items only.** This demo runs on a free AI tier (Gemini), whose inputs the provider may use and review. Each account can use the AI 40 times a day. After that, or when the free tier is busy, the app asks you to fill in the details by hand and keeps working.

## How accounts work (from the code)
- There are **no pre-made accounts**: the database starts with reference data only. Every account is created on the **Create account** page (`/register`).
- **Member:** the normal account. One member account can both report losses and log found items.
- **Point staff:** choose "Point staff", enter the `STAFF_INVITE_CODE` set on the server and pick the REVIA Point. Staff see the items at their point, can read and edit the sealed details, check items in and release them with the owner's code.
- **Admin:** needs `ADMIN_INVITE_CODE`. Admins handle disputes and flagged accounts. We do not hand out admin access for testing.
- After 5 wrong passwords, a username is blocked for 15 minutes. After 5 wrong handover codes, the account is blocked from trying codes for 15 minutes.

## Test accounts
These exist on the hosted app. The passwords are in the Canvas submission notes, never in the repository.

| # | Role | Username | Password | Set up as |
|---|---|---|---|---|
| 1 | Member: **owner** | `revia.owner` | in the Canvas notes | home city **Ifrane** |
| 2 | Member: **finder** | `revia.finder` | in the Canvas notes | home city **Ifrane** |
| 3 | **Point staff** at **AUI Campus Security** | `revia.staff` | in the Canvas notes | point: AUI Campus Security |

You can also create your own Member account. For the steps below, use two browsers, or one normal window and one private window.

## Scenarios

| # | Feature | Steps | Expected result |
|---|---|---|---|
| 1 | **Snap & Seal** | As the **finder**: *I found something* → **Upload a photo** of a small object with a visible mark (a sticker, an engraving, a scratch) → choose **AUI Campus Security** → **Seal and log this item** | Public fields appear (category, colour, brand), plus "2 sealed details" shown only as locks. The status is *Awaiting drop-off* and there is an item code like `RV-AUI-0001`. If the AI is busy, a manual form appears instead. |
| 2 | Desk check-in | As **staff**: *Point desk* → find the item → read the two sealed details → **Check in** | The status becomes *In custody*. Only staff at this point can see the sealed text. |
| 3 | **Trace** | As the **owner**: *I lost something* → record a voice note or type, for example *"Nsit wa7d l-portefeuille k7el f l-campus, fih sticker dyal AUI"* → **In my city** → set the time sliders → **Save report and start searching** | A report page with an agent console. A strong match opens **Prove it**. The item's code, photo and point are **not** shown yet. |
| 4 | **Prove it** (wrong) | Describe a mark that is **not** one of the sealed details | A refusal such as *"Your answer does not match this item. Nothing about it has been shared."*, with the number of attempts left. |
| 5 | **Prove it** (right) | Describe **both** sealed details, in any language | *"Ownership verified. Both sealed details match your description."* The chat and handover sections appear. |
| 6 | Chat moderation | Send a phone number, for example `06 12 34 56 78` | The message is blocked with the reason, and the other side never receives it. A normal message gets through. |
| 7 | **Handover** | Owner: *Pick up at the point* → **Save choice** → **Pay … into escrow** (sandbox, no real money) | A 6-digit code and a QR code appear. The escrow shows *Held in escrow*. |
| 8 | Release | Staff: *Point desk* → type the code → **Check code** → compare with the photo → **Release item** | The report shows *Returned*, the chat closes, and the finder gains Karma. |
| 9 | Documents lane | Finder: log a photo of a **fake** ID card (never a real one) | The item is routed to the authorities with no fee and no sealed details. A matching lost report says to collect it through official channels. |
| 10 | Stolen | Owner: tick **It was stolen, not lost** on a new report | Police guidance appears, the fee is 0 MAD and the case is flagged for review. |
| 11 | Widening | On a report still searching, press **Simulate Day +3 widening**, then **+7** | The agent console logs the region search, then the national search. |
| 12 | Status board | Open `/status` | Two KPIs: the API error rate (last 24 h) and the latest matching eval score (N / 5). |

## Known limits of the demo
- Payments run in a sandbox: no real money moves.
- Maps, routes and Safe Spot places come from free OpenStreetMap services. If those are unreachable, routes show as approximate straight lines.
- Free-tier AI can be slow or busy. Wait a minute, or use the manual form.
- Payment into escrow unlocks only once the desk has checked the item in (step 2). A Safe Spot meetup is the exception.
