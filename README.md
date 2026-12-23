English | [Türkçe](README.tr.md)

# Root 101

Step-by-step animated lessons for four core computer engineering courses: computer networks, information security and cryptography, penetration testing, and operating systems. Every topic is a page where you watch the mechanism work one step at a time, then try it yourself. Every page is available in Turkish and English.

**[root101.miracdeprem.com](https://root101.miracdeprem.com)**

The learning path has 24 units and 154 topics, from how two computers exchange a message to how a penetration test is reported.

## Features

- One page per topic, built around a step animation you can play, pause, rewind and jump through
- Scenes you can change: click a device or a part, pick another setting and the lesson plays again with your choice
- Isometric scenes with real devices: switches with ports and LEDs, routers, laptops, servers and the cables between them
- A real view panel next to the scene: the packet as Wireshark shows it, a terminal, or intermediate values
- Algorithmic topics such as Dijkstra, CRC and CIDR compute their own steps, so you can change the input and watch again
- A worked exam question, a short quiz with explanations, and the books and standards each topic comes from
- A page that maps common course names to the units, so students can find their own course
- The penetration testing lessons are conceptual simulations and contain no tools for real targets
- Readable without JavaScript: every step is also in the page as text
- Keyboard controls, screen reader support and reduced motion support

## Screenshots

The learning path:

![Home page with 24 units and their topics](docs/goruntuler/en/ana-sayfa.png)

A desk scene, where every device can be clicked and changed:

![Hub and switch lesson with an isometric desk and a Wireshark panel](docs/goruntuler/en/hub-switch.png)

A sequence diagram:

![TCP connection lesson](docs/goruntuler/en/tcp-baglanti.png)

A topic that computes its own steps:

![AES lesson](docs/goruntuler/en/aes.png)

## Tech Stack

- Astro for static pages
- React and TypeScript for the interactive parts
- A step engine and an isometric SVG drawing layer written for this project
- MDX for the lesson texts, Zod for content validation
- Vitest, Playwright and axe for tests
- Vercel for hosting

## Installation

Node.js 24 is needed.

```sh
git clone https://github.com/MrcDprm/root101.git
cd root101
npm install
npm run dev
```

The site opens at `http://localhost:4321`. Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Builds the static site into `dist/` |
| `npm test` | Runs the unit and content tests |
| `npm run test:e2e` | Builds the site and tests it in a browser |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code rules |

Each topic lives in `icerik/<course>/<unit>/<topic>/`: `konu.ts` holds the steps, `tr.mdx` and `en.mdx` hold the texts.

## What I Learned

- **State over animation.** Each step describes how the scene looks, not how it moves. Going back or jumping to a step became a single array lookup, and the transitions are produced by the engine.
- **Lessons that compute themselves.** CRC, Dijkstra, AES, page replacement or a SQL query are really computed. The tests compare the results with values worked out by hand or with Node's own crypto, so the numbers on the page and in the text cannot drift apart.
- **Layout as a test.** Text width is measured without a browser, and a test fails if a label overflows its box or covers another shape on a phone screen.
- **Boxes that agree with each other.** Most of the mistakes found in reviews were two texts on the same screen saying different things. Checking them against each other in tests caught what checking each one alone did not.
- **Breaking a rule on purpose.** A test is only trusted after the rule it protects has been broken once and the test has failed.
- **A strict security policy on a static site.** Astro writes the hashes of inline scripts into each page, so nothing is loaded from other servers.

## License

The code is released under the [MIT License](LICENSE). The lesson content, texts and drawings, is released under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
