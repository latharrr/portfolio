// The long version of each case study: the body of /work/<slug>. Only the build reads it (src/prerender.ts), so none of it ships in the app.
// Facts only, from each project's own README, its load-test or eval report, and the résumé. Never add a number that isn't in one of those.
export type Case = {
  alt: string // what the poster shows
  status: string
  intro: string
  sections: { h: string; body: string }[] // body is HTML
}

export const cases: Record<string, Case> = {
  proofmart: {
    alt: 'ProofMart home page: the line "Point at the row" above a sample bank statement with two rows flagged',
    status: 'Live beta, in production use at one company',
    intro: 'ProofMart is a document forensics API for PDF bank statements. It adds up every row again and marks the line where the numbers stop agreeing. I built the web app, the PDF pipeline, the public API and the command-line client.',
    sections: [
      { h: 'How it checks a statement', body: `<p>Say an account holds 12,000.00 and a payment of 1,000.00 goes out. The next balance should read 11,000.00. If the page says 12,500.00, ProofMart returns FAIL and puts that sum beside the row.</p>
<p>The website, the API and the command line all run the same steps. ProofMart validates the file, extracts the text with its position on the page, and runs OCR only on the pages that need it. Then six fixed checks go through the numbers.</p>
<table><thead><tr><th>Check</th><th>What it flags</th><th>Verdict</th></tr></thead><tbody>
<tr><td>Balance break</td><td>A balance that doesn't follow from the row before it</td><td>FAIL</td></tr>
<tr><td>Cross-page total</td><td>Totals that disagree from one page to the next</td><td>FAIL</td></tr>
<tr><td>Date sequence</td><td>Rows out of date order</td><td>REVIEW</td></tr>
<tr><td>Duplicate</td><td>The same transaction listed twice</td><td>REVIEW</td></tr>
<tr><td>OCR confidence</td><td>Scanned text it couldn't read reliably</td><td>REVIEW</td></tr>
<tr><td>Encoding</td><td>Text with broken character encoding</td><td>REVIEW</td></tr>
</tbody></table>` },
      { h: 'Why no AI decides the verdict', body: `<p>A risk team has to be able to explain why it turned a document down. ProofMart's answer is arithmetic, so the same file always gets the same verdict and anyone can redo the sum by hand.</p>
<p>A check that lacks the columns it needs reports "insufficient data". If none of the checks could run, the verdict is INCONCLUSIVE.</p>` },
      { h: "Handling other people's documents", body: `<p>A signed-out upload is deleted when its scan finishes. Saved results sit behind row-level security, and the test suite tries to read one customer's data as another. API keys are stored only as SHA-256 hashes, and webhooks are signed.</p>
<p>Any saved result can be downloaded as a PDF with an Ed25519 signature, which anyone can check without an account. 197 unit tests pass. The seven OCR tests need a browser at a fixed path, so the automatic run on each push leaves them out.</p>` },
      { h: "What it can't tell you", body: `<p>CLEAR means the statement agrees with itself. It doesn't prove the bank issued it. I also haven't measured how well the OCR copes with real scans, so a poor scan should still go to a person.</p>` },
    ],
  },
  gapl: {
    alt: 'Gapl home page: the line "Six seconds. Here\'s what they saw." beside a sample report that rejects a resume with a readiness score of 65',
    status: 'Live beta, about ten early users',
    intro: 'Gapl is an AI resume checker that reads your resume the way a recruiter would, points at the line that hurt it and plans how to close the gap. I built it on my own, from the AI pipeline to payments and the admin panel.',
    sections: [
      { h: 'What a candidate gets', body: `<p>You upload a PDF or paste the text, then pick a role and a company tier. Gapl returns a readiness score, an ATS fit and the signals that helped or hurt. A CV builder rewrites weak bullets, and a weekly roadmap covers the missing skills.</p>` },
      { h: 'The bug my own test set caught', body: `<p>In November 2026 I wrote 44 test documents for the upload check: 27 resumes and 17 files that weren't resumes. The first run got 41 right.</p>
<p>All three misses were resumes, rejected because their projects mentioned things like invoices and receipts. The filter acted on those words before it looked for any sign of a resume. Now they only count against a file that doesn't read like a resume to begin with.</p>
<table><thead><tr><th>Upload check</th><th>Before</th><th>After</th></tr></thead><tbody>
<tr><td>Resumes accepted</td><td>24 of 27</td><td>27 of 27</td></tr>
<tr><td>Other files rejected</td><td>17 of 17</td><td>17 of 17</td></tr>
<tr><td>All 44 documents</td><td>41 right</td><td>44 right</td></tr>
</tbody></table>
<p>The documents are still in the suite. If the bug comes back, the run fails.</p>` },
      { h: 'One gateway for every AI call', body: `<p>Every AI task goes through one piece of code. It tries the main model, moves to a backup if that fails, and records the tokens and cost of each call. One failed call doesn't reach the candidate as an error.</p>` },
      { h: 'Which email earned the sale', body: `<p>Links in Gapl's emails run through a tracking subdomain. When someone pays or finishes a report, the credit goes to the last email they clicked in the previous 30 days. Webhooks from the email provider are checked for a valid signature and de-duplicated before anything is saved.</p>` },
      { h: 'What I still have to measure', body: `<p>The 44 documents are synthetic. They show that the pipeline behaves, and say nothing yet about how often Gapl's verdict matches a real recruiter's. I haven't tested it under load either.</p>` },
    ],
  },
  spraykart: {
    alt: 'Spraykart home page: an End of Year sale banner with perfume bottles in front of fireworks',
    status: 'Live store',
    intro: 'Spraykart is an online perfume store on Shopify. I worked on it with the team at Spraykart LLP.',
    sections: [
      { h: 'My part', body: `<p>I worked on the store set-up, the catalogue, custom theme sections in Liquid (Shopify's template language) and the launch campaigns, and on running the store day to day.</p>` },
    ],
  },
  lputv: {
    alt: 'LpuTV start screen: a white card with a red Step in button in front of a red curtain, beside a strip of sample chats',
    status: 'Live, no sign-up needed',
    intro: 'LpuTV is a text and video chat that pairs two students at random and keeps both names hidden until each of them says yes. I built the app and the realtime server, and I look after the machine it runs on.',
    sections: [
      { h: 'How a match works', body: `<p>There's no sign-up. You press start and the server pairs you with someone else who is waiting. Text passes through the server without being saved. Video goes from browser to browser over WebRTC, and through a relay I host when a network blocks the direct route.</p>` },
      { h: '10,000 people on one small server', body: `<p>On 21 October 2026 I ran simulated students against a copy of the release on the live server, a machine with two virtual CPUs. Each one searched, matched, chatted and moved on. My target was a match within five seconds for 95% of them.</p>
<table><thead><tr><th>Users at once</th><th>Failed</th><th>95% matched within</th><th>CPU, one core</th><th>Memory</th></tr></thead><tbody>
<tr><td>1,000</td><td>0</td><td>1.9 s</td><td>19%</td><td>142 MB</td></tr>
<tr><td>4,000</td><td>0</td><td>2.8 s</td><td>36%</td><td>374 MB</td></tr>
<tr><td>8,000</td><td>0</td><td>4.4 s</td><td>42%</td><td>467 MB</td></tr>
<tr><td>10,000</td><td>0</td><td>5.2 s</td><td>46%</td><td>555 MB</td></tr>
</tbody></table>
<p>The target held up to 8,000. At 10,000 everyone still got a match, 95% of them within 5.2 seconds. <a href="https://github.com/latharrr/lpuconnect/blob/main/docs/LOADTEST.md">The full report is on GitHub</a>.</p>` },
      { h: 'Consent is checked on the server', body: `<p>Names are sent only after both people accept, and a video call starts only when the other person agrees. The server checks this itself, so a modified app can't skip a step. Reporting someone ends the chat and blocks the pair.</p>` },
      { h: 'Deploys that undo themselves', body: `<p>A new version starts on a spare port and has to pass a smoke test before any traffic reaches it. If it fails, the script rolls back and the old version keeps serving. About 50 backend tests run on every push, plus a run of the whole flow in two browsers with fake cameras.</p>` },
      { h: 'Where it stops', body: `<p>LpuTV runs as a single process. At 20,000 simulated users one core was full, so going further means several processes sharing state. I'll build that when real traffic needs it. The simulated users also ran on the same machine as the server, which real ones won't.</p>` },
    ],
  },
  saathi: {
    alt: 'Saathi home page: the line "Your LPU admin, in one chat" above a phone with a WhatsApp chat open',
    status: 'Live, invite only for now',
    intro: "Saathi is a WhatsApp AI agent that answers a student's questions from their own university account: results, marks, notices, leave balance. It won 1st Rank in AI for Education at the NextGen AI Hackathon 2026.",
    sections: [
      { h: 'What a student can ask', body: `<p>"How many leaves do I have left?" The answer comes from the student's own account, in plain words. Saathi also works with Google Sheets, Forms, Calendar and Gmail drafts, so an answer can become rows in a tracker or a draft email.</p>` },
      { h: 'Nothing is sent without a tap', body: `<p>An agent with access to someone's account can do real damage with one confident mistake. So Saathi treats reading and writing differently.</p>
<p>Asking for your marks changes nothing, and Saathi just answers. Anything that sends, fills in or changes something comes back as a proposal first: "Ready to write 3 rows. Tap yes to write them." If the student does nothing, nothing happens.</p>
<p>The rule sits in the code that does the writing. A prompt can be talked round, and this can't.</p>` },
      { h: 'Looking after a university login', body: `<p>Students enter their university password on a hosted sign-in page, and it never reaches the database. Linked accounts are encrypted. Saathi remembers a fact only after the student confirms it, and deletes their data on request.</p>` },
      { h: 'Why WhatsApp', body: `<p>Students already had it open, so there was no app to install and no new habit to learn. That mattered more than the choice of model.</p>
<p>There's a version for small businesses too: <a href="/labs/whatsapp-receptionist">a WhatsApp AI receptionist</a>, with a demo you can message.</p>` },
      { h: 'Why it is still invite only', body: `<p>Each kind of read goes to a small group before it opens to everyone. When a source isn't ready, Saathi says so, because a guessed mark is worse than no answer. The product code is private. <a href="https://github.com/latharrr/saathi-case-study">The design notes are on GitHub</a>.</p>` },
    ],
  },
  'picapool-ops': {
    alt: 'The public page of the suite, plan.picapool.tech: the line "Stop saying we should totally do this" beside cards for trips, hangouts, sports and study',
    status: 'Internal tools; plan.picapool.tech is the public part',
    intro: "The Picapool Ops Suite is a set of 15+ internal tools I shipped in eight weeks from the startup's founder's office. It runs from a CRM and a WhatsApp dashboard to an AI analyst that answers questions about the business in plain English.",
    sections: [
      { h: 'What the suite covers', body: `<ul>
<li><b>CRM.</b> What each person can see and change depends on their role. The CTO advised on the database design.</li>
<li><b>WhatsApp dashboard.</b> The team's customer conversations in one place, on the WhatsApp Business API.</li>
<li><b>Merchant onboarding.</b> Sign-up flows for new partner merchants.</li>
<li><b>Attribution.</b> A Python service fingerprints every event and removes duplicates, so someone who signs up on the ground and again online is counted once. It replaced download counts.</li>
<li><b>Daily numbers.</b> A KPI digest goes out each day, and n8n workflows handle enrichment and link tracking.</li>
</ul>` },
      { h: "An AI analyst that can't break the database", body: `<p>You ask a question in plain English and get an answer from the company's own Postgres database, all 79 tables of it.</p>
<p>The risky part is that a language model writes the SQL. Nothing it writes runs directly. Each query is parsed into a syntax tree first, and only read-only statements get through. The team can also ask a Telegram bot, which works from the same data.</p>` },
      { h: 'What the tools ran', body: `<table><tbody>
<tr><td>Campus push, two months</td><td>3,000+ students reached</td></tr>
<tr><td>Flat-launch drive</td><td>1,000+ submissions in 72 hours</td></tr>
<tr><td>Dandiya Nights, a matching app for Navratri</td><td>640 sign-ups and 174 matches in five days</td></tr>
</tbody></table>` },
      { h: "Why there aren't more screenshots", body: `<p>These are internal tools with company data in them, so the dashboards stay private. The picture above is <a href="https://plan.picapool.tech">plan.picapool.tech</a>, the part anyone can open.</p>` },
    ],
  },
  sola: {
    alt: 'Sola home page: the line "Get paid. Sola does the rest." over a field by the sea at sunset',
    status: 'Concept, live',
    intro: 'Sola is a concept site for a freelancer bank account that sets tax aside the moment a client pays. The bank is fictional. I made the site to show how that product could feel.',
    sections: [
      { h: 'Showing the split', body: `<p>The page explains the idea with one payment. $2,400.00 comes in from a client, and you watch $600 go to tax, $240 to savings and $1,560 to the card. The screens are marked as concepts with example amounts.</p>` },
      { h: 'How the scroll works', body: `<p>The film is a set of still frames drawn on a canvas, and scrolling moves through them. Frames near your position are decoded in the background, so the picture keeps up. The rest is plain JavaScript with no framework.</p>` },
    ],
  },
  meridian: {
    alt: "Meridian's opening scene: a rocket on its launch pad at dawn beside live mission readouts",
    status: 'Concept, live',
    intro: 'Meridian is a scroll-driven 3D flight from the launch pad to Neptune, with sizes and distances to scale and planets where they are today. A rocket launches at dawn, and its spacecraft passes the Moon, Mars, Jupiter, Saturn, Uranus and Neptune before looking back at Earth.',
    sections: [
      { h: 'Keeping a spacecraft steady at that distance', body: `<p>The spacecraft is 20 m long and ends up 4.5 billion km from the Sun. Graphics cards don't have the precision for that, and objects start to shake.</p>
<p>Meridian keeps positions in double-precision kilometres and places everything relative to the camera on each frame. A logarithmic depth buffer covers everything from half a metre away to far beyond Neptune.</p>` },
      { h: 'Planets where they are today', body: `<p>Positions come from each planet's orbital elements, so the page shows where they are on the day you open it. Sizes and distances are to scale, and the light times are real.</p>` },
      { h: 'Scrolling backwards works', body: `<p>The camera, the rocket stages, the smoke and the readouts are all worked out from one number, which is how far into the mission you are. Scroll back and the launch plays in reverse. On a slower machine the render resolution drops to hold the frame rate.</p>` },
      { h: 'Credits', body: `<p>Planet, Moon and Earth maps are from <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> under CC BY 4.0. Meridian needs a browser with WebGL 2.</p>` },
    ],
  },
  'second-crack': {
    alt: 'Second Crack home page: a large red coffee cherry on crimson, with the line "Coffee is a fruit."',
    status: 'Concept, live',
    intro: 'Second Crack is a concept site for a small-batch coffee roaster in Delhi, built on one idea: coffee is a fruit. The products and prices are samples.',
    sections: [
      { h: 'One cherry, all the way through', body: `<p>The page opens on a red coffee cherry. Scrolling splits it, and the same scroll takes the bean through the roast while a temperature readout climbs. After that come the four farms, a pour-over timer and the shop.</p>` },
      { h: 'How it is built', body: `<p>The cherry is real 3D, drawn with Three.js. GSAP ties it to the scroll position and Lenis smooths the scroll itself.</p>` },
    ],
  },
}
