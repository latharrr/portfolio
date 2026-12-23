# deepanshulathar.com

The portfolio of Deepanshu Lathar, a full-stack AI engineer in Delhi NCR. I build internal tools, AI agents and automations for startups.

Live: https://deepanshulathar.com · What I build: https://deepanshulathar.com/expertise · Freelance: https://143.lat

## Case studies

- [Picapool Ops Suite](https://deepanshulathar.com/work/picapool-ops): 15+ internal tools shipped in 8 weeks, including an AI analyst that can only read the database
- [Saathi](https://deepanshulathar.com/work/saathi): a WhatsApp AI agent that acts only after a tap. 1st Rank, AI for Education, NextGen AI Hackathon 2026
- [ProofMart](https://deepanshulathar.com/work/proofmart): a document forensics API that re-adds every row of a bank statement, with no AI in the verdict
- [Gapl](https://deepanshulathar.com/work/gapl): an AI resume checker, and the 44-document test set that caught its worst bug
- [LpuTV](https://deepanshulathar.com/work/lputv): student video chat on WebRTC, load-tested to 10,000 simulated users

## How this site works

React, React Three Fiber, GSAP and Lenis draw a 3D walk through the work. Visitors without WebGL or with reduced motion get a plain page instead, and so do crawlers. The build writes each `/work/<slug>` as a complete HTML page (`src/prerender.ts`), along with the sitemap, structured data and `llms.txt`.

## Run it

```
npm install
npm run dev
npm run build
npm test
```

## Contact

deepanshu@143.lat · [LinkedIn](https://linkedin.com/in/deepanshulathar) · [GitHub](https://github.com/latharrr)
