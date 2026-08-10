# Interviewer's guide

**Do not share this file with the candidate.** Point them at `README.md`.

This file exists on `main` only — the three `bug/*` branches have it deleted,
so you can hand any of them over as-is. For the **B** tasks, which run on
`main`, either push a stripped branch:

```bash
git checkout -b exercise main && git rm -q TEST.md
git commit -q -m "docs" && git push origin exercise && git checkout main
```

…or simply do not push `main` at all, and push only the branch that candidate
needs.

The app is a shopping cart. It needs no explaining — the candidate can look at
it and know what it is supposed to do, which means all the difficulty sits in
the debugging, not in understanding the domain.

| Option | What it is | Branch | Difficulty | Time |
| --- | --- | --- | --- | --- |
| **A1** | Cart total is wrong | `bug/cart-total-ignores-quantity` | Easy | 15–25 min |
| **A2** | Failed checkout eats the cart | `bug/cart-lost-on-failed-checkout` | Medium | 25–35 min |
| **B1** | Add a rate limiter | `main` | Medium | 30–40 min |
| **B2** | Add a required field | `main` | Easy–medium | 25–35 min |
| **C** | Add to cart does nothing | `bug/frontend-silent-add` | Easy to solve, best to watch | 20–30 min |

Pick one. Two in a 60-minute slot is possible (A1 then C) but you will learn
more from one done properly.

### How each bug shows up in the test suites

This is the main thing to know before you pick. Baseline on `main` is
**151 unit tests passing** and **43 smoke checks passing**.

| Branch | `npm test` | `npm run smoke` |
| --- | --- | --- |
| `bug/cart-total-ignores-quantity` | **14 failures** | fails |
| `bug/cart-lost-on-failed-checkout` | 151 pass — **green** | **3 failures** |
| `bug/frontend-silent-add` | 151 pass — **green** | 43 pass — **green** |

So the three exercises test different things:

- **A1** rewards running the tests. The suite points at the area; they still
  have to read a failure, trace it to the source, and fix the cause.
- **A2** cannot be found by running `npm test`. They have to reproduce it, or
  think to run the smoke suite (which needs a server in a second terminal).
- **C** cannot be found by running anything on the server at all. Both suites
  say everything is fine, because the bug is in the browser.

---

## Before the interview

```bash
git clone <your-repo-url> corner-store
cd corner-store
npm install
npm test          # expect: 151 passing
```

Push it somewhere the candidate can clone, **with all branches**:

```bash
git push -u origin main
git push origin bug/cart-total-ignores-quantity bug/cart-lost-on-failed-checkout bug/frontend-silent-add
```

> Branch names give the answer away. Push the one you are using under a neutral
> name:
>
> ```bash
> git push origin bug/cart-lost-on-failed-checkout:exercise
> ```

### Message to send beforehand

> The repo is at `<url>`. Please clone it and run `npm install` before we
> start, so we do not spend interview time on setup. You will need Node 20+
> (`node --version`).
>
> Do not run the app yet — I will give you a branch at the start. Use whatever
> tools you normally use, including AI editors. Please share your screen.

### Read this out at the start

> - Please think out loud. I care much more about how you approach this than
>   whether you finish.
> - Use anything you normally use — AI editor, Google, curl, devtools.
> - Ask me anything about how the shop is meant to behave. I will answer. If
>   you ask where the bug is I will probably deflect, but asking costs nothing.
> - There is no trick. It is an ordinary bug in ordinary code.

They will want two terminals: one for `npm start`, one for everything else.
Say so — it saves a fumble that tells you nothing.

---

# A1 — The cart total is wrong

**Branch:** `bug/cart-total-ignores-quantity` · Easy

### What to say

> This is our shop. Add a few things to the cart and look at the total.
>
> A customer emailed to say we undercharged them — they bought several of one
> item and were only charged for one. Can you find it and fix it?

### The symptom

Add 3 bags of pasta ($3.00 each):

- the line says **3 × $3.00 = $9.00** — correct
- the subtotal says **$3.00** — wrong

Every price in the shop is a whole dollar and tax is 10%, so the right answer
is checkable in your head — there is no ambiguity about whether the total is
wrong.

The line total and the subtotal disagree on the same screen. That contradiction
is the whole clue.

### Root cause

`src/domain/pricing.ts`:

```ts
// bug branch
return sumCents(lines.map((line) => line.unitPriceCents));

// main
return sumCents(lines.map((line) => line.lineTotalCents));
```

`computeSubtotal` adds up the **unit** prices instead of the **line** totals, so
quantity is thrown away. Each line is priced correctly on the way in — only the
sum is wrong, which is why the display disagrees with itself.

```bash
git diff main..bug/cart-total-ignores-quantity
```

### The path you want

1. Reproduce, and notice the line total is right while the subtotal is wrong.
   That single observation rules out product prices, the cart, and the line
   maths, leaving only the summing step.
2. Run `npm test`. Fourteen failures, and the pricing ones name it directly:
   `scales with quantity rather than counting a line once`.
3. Open `src/domain/pricing.ts`, read `computeSubtotal`, spot `unitPriceCents`.
4. Fix it, re-run `npm test`, confirm 151 green.

15 minutes for a good intern. If they finish quickly, move to B2 or ask the
follow-ups below.

### Hints, one at a time

1. "Does the line total look right to you? What about the subtotal?"
2. "Have you run the tests?"
3. "Which file would you expect the subtotal to be calculated in?"
4. "Read `computeSubtotal` line by line. What is it adding up?"

### Watch for

- **Fixing the test instead of the code.** It happens, and it is worth
  noticing. If they edit `pricing.test.ts` to expect the wrong number, ask
  "which one is right — the test or the code?"
- **Fixing it in the wrong layer**, e.g. multiplying by quantity in the
  serializer or the UI. Ask: "if another client used this API, would it get the
  right number?"
- Not running the tests at all. It is the cheapest possible move here and it
  hands them the answer.

### Follow-ups if there is time

- "Add a test that would have caught this." (The best possible answer — and
  `pricing.test.ts` shows them the pattern.)
- "Why is all the money stored in cents?" (Looking for: floats lose pennies.)

---

# A2 — A failed checkout empties the cart

**Branch:** `bug/cart-lost-on-failed-checkout` · Medium

### What to say

> This is our shop. Some things are low on stock, and one is sold out — we only
> find out at checkout, because stock moves while people are shopping.
>
> A customer complained that when their checkout failed, their whole cart was
> wiped and they had to start again. Can you reproduce that and fix it?

### The symptom

1. Add **Sourdough Loaf** (stock 0) and a couple of other things
2. Click Checkout
3. You get the correct error: `Not enough stock for: Sourdough Loaf (wanted 1, 0 left)`
4. **The cart is now empty.** No order was created either — the customer has
   lost their basket and got nothing for it

`npm test` is **completely green**, so running the tests will not find this.

### Root cause

`src/domain/orders.ts`, in `checkout`. The bug branch moves `cart.clear()` from
the end of the function up above the stock check:

```ts
// bug branch — after the empty-cart check, before the stock check
const coupon = cart.getCoupon();
const couponCode = cart.getCouponCode();

// Empty the cart up front so a double-click on Checkout cannot submit the
// same order twice.
cart.clear();

const problems = findStockProblems(lines);
if (problems.length > 0) { throw new ConflictError(...); }
```

The comment is the kind of thing someone would genuinely write — preventing
double submission is a real concern. It just makes the failure path destructive.
On `main`, `cart.clear()` is the last thing that happens, after every check has
passed.

```bash
git diff main..bug/cart-lost-on-failed-checkout
```

### Why the tests do not catch it

`tests/orders.test.ts` has a `when there is not enough stock` block that
asserts a conflict is thrown, no order is created, and stock is untouched — but
**not** that the cart survives. That gap is realistic: whoever wrote it was
thinking about double-charging and stock corruption, and did not think about
the cart.

The best possible fix from a candidate is the one-line code change **plus** the
missing test. If they add it unprompted, that is the strongest signal available
in any of these exercises.

### The path you want

1. Reproduce it in the UI. Confirm the error message is correct and the cart is
   gone — those are two separate facts.
2. Confirm against the API rather than trusting the screen:

   ```bash
   curl -s -X POST http://127.0.0.1:3000/api/cart/items \
     -H 'Content-Type: application/json' -d '{"productId":"sourdough"}'
   curl -s -X POST http://127.0.0.1:3000/api/checkout \
     -H 'Content-Type: application/json' -d '{}'
   curl -s http://127.0.0.1:3000/api/cart      # empty, and it should not be
   ```

3. Ask "what empties the cart?" — grep for `clear(`. There are only a few call
   sites, and one of them is in `checkout`.
4. Read `checkout` top to bottom and notice the clear happens before a step
   that can still throw.
5. Move it to the end. Re-run `npm test` (green), then `npm run smoke` (now
   green too).

### Hints

1. "Is the error message right?" (Yes — the shop is right to refuse.)
2. "So what *shouldn't* have happened?"
3. "What empties a cart? How many places in the code can do that?"
4. "Walk me through `checkout` line by line. Which lines can throw?"
5. "What has already changed by the time it throws?"

### Watch for

- **Fixing it in the UI** by re-adding the items after a failed checkout. Push
  once: "if someone used our API directly, would their cart survive?"
- **Wrapping it in try/catch and restoring the cart afterwards.** It works, but
  ask them to compare it with simply not clearing until the end — you are
  looking for "don't change anything until you know it will succeed."
- Whether they notice the test gap. Prompt with: "why didn't the tests catch
  this?" A strong candidate goes and looks at the stock-failure tests.

### Follow-up

- "The comment says clearing early prevents double submission. Is that a real
  problem? How would you solve it without this bug?" (Looking for: an
  idempotency key, disabling the button, or checking whether an identical order
  was just created. Mostly you want them to engage with the tradeoff rather
  than dismiss the comment.)

---

# C — Add to cart does nothing

**Branch:** `bug/frontend-silent-add` · Easy to solve, the most informative to watch

Both suites are green here — 151 unit, 43 smoke — because the bug is entirely
in the browser. If they go looking on the server, the server will keep telling
them it is fine.

### What to say

> Here is the shop. Try adding something to your cart.
>
> Users are reporting that the Add to cart button does nothing at all. No item
> appears, no error, nothing. What is going on?

Then say nothing and watch what they open first. **That is the measurement.**

### The symptom

Click **Add to cart**. The button greys out for a moment, comes back, and
nothing else happens. No item in the cart. No error on screen. Console is
clean.

In the Network tab: `POST /api/cart/items` → **400**, with

```json
{ "error": { "code": "VALIDATION_FAILED",
             "details": [{ "path": "productId", "message": "is required" }] } }
```

…which looks absurd, because the request payload plainly contains `productId`.

### Root cause

Two changes in `public/app.js`, and you need both to explain the symptom.

**1. The request has no `Content-Type` header.**

```js
// main
options.headers['Content-Type'] = 'application/json';
options.body = JSON.stringify(body);

// bug branch — header line deleted
options.body = JSON.stringify(body);
```

`express.json()` only parses a body when the content type says it is JSON.
Without the header, `req.body` stays empty and validation correctly reports
`productId` as missing. The browser defaults to `Content-Type: text/plain;charset=UTF-8`
for a string body, which is visible in the request headers in devtools.

**2. The error is swallowed.** The `.catch` in the add-to-cart handler was
reduced to an empty function, so the 400 never reaches the screen or the
console. That is what turns "an error appeared" into "nothing happened".

```bash
git diff main..bug/frontend-silent-add
```

### The path you want

1. **Open devtools before opening the editor.** Network tab, click the button,
   see the red 400. This is the entire signal — note literally what they open
   first.
2. Read the response body. Register the contradiction: it says `productId` is
   missing, and it is right there in the payload.
3. Look at the **request headers**, see `Content-Type: text/plain`, connect it
   to how the server parses bodies.
4. Confirm outside the app before changing code:

   ```bash
   # no header -> 400
   curl -s -X POST http://127.0.0.1:3000/api/cart/items -d '{"productId":"pasta"}'

   # with header -> 201
   curl -s -X POST http://127.0.0.1:3000/api/cart/items \
     -H 'Content-Type: application/json' -d '{"productId":"pasta"}'
   ```

   Proving the server is fine before touching the client is exactly the
   instinct this exercise is for.
5. Add the header back. Then, ideally unprompted: "why did this fail silently?"
   and restore the error handling.

**The second fix is the differentiator.** Restoring the header makes the button
work. Restoring the `.catch` means the next person to break this gets an error
message instead of a mystery. Many candidates stop at the first — if they do,
ask: "if this broke again next month, would the next engineer have an easier
time than you just did?"

### Hints

1. "What have you got open right now?" (nudge toward the browser)
2. "Does the request reach the server at all?"
3. "What did the server send back?"
4. "It says `productId` is missing. Do you believe it?"
5. "Compare the request headers with what the API expects."
6. "How does Express decide whether to parse a body as JSON?"

### Watch for

- Reading `validation.ts` and concluding the server validation is broken. It is
  not — they are debugging the wrong process.
- "Fixing" it server-side by accepting unparsed bodies or adding a permissive
  body parser. Ask: "which side is actually misbehaving?"
- Finding the header but never asking why there was no error message.

---

# B — Unfamiliar codebase (no bug, `main`)

Both B tasks are real features with an obvious right home in the code. The
point is not production quality — it is whether they can find their way around
a codebase they have never seen.

Let them use AI tools freely, and **watch what they ask**. "Where does
validation happen in this repo?" is exactly right. Pasting the task in and
accepting 80 lines that ignore the codebase's conventions is the failure mode.
The tell: ask "why does this line do X?" about something the AI wrote.

## B1 — Rate limit adding to the cart

> Anyone can hammer our add-to-cart endpoint right now. Add a rate limit:
> **10 requests per minute per IP** on adding to the cart. Over the limit
> should be a `429` using the same error shape as the rest of the API.
> Browsing and viewing the cart should be unaffected. No new dependencies.

**What good looks like**

- A new `src/middleware/rateLimit.ts`, shaped like the factories in
  `middleware/core.ts` (a function returning a `RequestHandler`).
- A `Map` of IP → timestamps, or a fixed-window counter. Either is fine.
- **Reusing `RateLimitError` from `src/errors.ts`.** It already exists, already
  produces a `429` in the right envelope, and **is referenced nowhere**.
  Finding it is the single best signal in this task.
- Mounted on the add-to-cart route only. There is a comment marking the spot in
  `server.ts`:

  ```ts
  // NOTE (interview task B): a rate limiter for adding to the cart would mount
  // here, in front of the cart routes.
  app.use('/api/cart', createCartRoutes(...));
  ```

  Mounting it there throttles `GET /api/cart` too, which the brief ruled out.
  Watch whether they notice and scope it to the POST.

**Verify with**

```bash
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code} " -X POST http://127.0.0.1:3000/api/cart/items \
    -H 'Content-Type: application/json' -d '{"productId":"apple"}'
done; echo
# want: 201 x10 then 429 429
```

**Probes if they finish early**

- "What happens to that Map after a week of uptime?" (unbounded; needs eviction)
- "We are about to run three instances behind a load balancer. Still work?"
  (no — per-process state)
- "We are behind a proxy. Is `req.ip` the client?" (`app.set('trust proxy', ...)`
  is already in `server.ts` — a nice thing to spot)

## B2 — Add a required field

> Product wants gift wrapping. Add a required `giftWrap` field when adding to
> the cart — `none`, `paper`, or `ribbon`. A request without it should be
> rejected, and it should show up on the cart line.

**What good looks like**, in order:

1. `src/types.ts` — a `GiftWrap` union and `GIFT_WRAP_OPTIONS` array. The file
   already does exactly this for `Category`; copying that is the right move.
2. `src/domain/validation.ts` — the field in `validateAddItem`. There is no
   enum helper yet, so they either write one or inline the check. Either is
   fine; watch whether they follow the existing issue-collecting style rather
   than throwing on the first problem.
3. `src/domain/cart.ts` — `CartItem` carries it, so two of the same product
   with different wrapping are either separate lines or a documented decision.
   **This is the interesting part** and a great thing to discuss: there is no
   single right answer, and a candidate who raises the question unprompted is
   doing well.
4. `src/routes/serializers.ts` — include it in `LineDto`.
5. `public/` — a selector on the product card.
6. Tests — `validation.test.ts` has a `reports every problem at once` test
   asserting the exact set of missing-field paths, which **will fail** once
   `giftWrap` is required. They must update it.

`npm run typecheck` becomes a to-do list once the field is required in
`CartItem`. Watch whether they find that lever or grind file by file.

**Hints**

1. "Is there a field already in here that works the way this one should?"
2. "Follow `category` through the codebase."
3. "What does `npm run typecheck` say?"
4. (If they have not raised it) "What happens if I add one paper-wrapped apple
   and one ribbon-wrapped apple?"

---

# What to write down

Score 1–4. The middle grades are where real candidates land.

**Hypothesis discipline** — Did they reproduce before changing anything? Did
they notice what *doesn't* break as well as what does? Narrowing by contrast
(the line total is right, the subtotal is wrong) is the highest-value move in
A1 and A2.
`4` states a hypothesis then tests it · `1` edits code before reproducing.

**Tool reach** — Right tool first: devtools for a browser symptom, curl to
isolate the server, the test suite for logic. For C this is the whole signal —
note literally the first thing they open.
`4` right tool immediately · `1` guesses without instrumenting anything.

Print debugging is not a negative on its own. A `console.log` aimed at a
specific hypothesis is fine; twenty scattered ones are not.

**Pivoting** — `4` drops an unproductive approach within 2–3 tries and says why
· `2` hammers the same idea for 10+ minutes.
Note when they first go quiet and for how long.

**Communication** — `4` you always know what they believe and why · `2` long
silences you have to interrupt.
A quiet minute of reading is fine. Five minutes of silent editing is not.
Good prompt: "what are you looking at?"

**Asking vs guessing** — Reward precise questions about intended behaviour:
"should the cart survive a failed checkout?", "is the limit per IP or per
session?", "should two different gift wraps be separate lines?" These are
underspecified on purpose.

**Verification** — Did they re-run the reproduction after fixing? The whole
suite? Did they add a test? Adding the missing test in A2 is the strongest
single signal in the whole set.

**Cause vs symptom** — See the "watch for" list in each section. When they
patch the wrong layer, push once. Self-correcting under one push is nearly as
good as getting it right first time.

---

# Running it

**Reset between candidates**

```bash
git checkout main
git checkout -- .
git clean -fd
```

All state is in memory, so restarting the server resets the shop.

**If something goes wrong**

- Port 3000 taken → `PORT=3001 npm start`, and
  `STORE_URL=http://127.0.0.1:3001 npm run smoke`. Check the startup log
  actually says `listening on` — if another server is already up, `npm start`
  exits and they will be poking a stale process.
- `npm run smoke` cannot connect → no server running in the other terminal.
- Node too old → needs 20.6+ for `node --import`.

**They accidentally fix it while refactoring.** Ask them to explain what was
wrong before their change. If they can, give full credit — the diagnosis is
what you were buying.
