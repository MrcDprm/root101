English | [Türkçe](README.tr.md)

# Root 101

Step-by-step animated lessons for four core computer engineering courses: computer networks, information security and cryptography, penetration testing, and operating systems. Every topic is a page where you watch the mechanism work one step at a time, then try it yourself. Turkish is the main language and English is included.

The project is in development. The site opens once all four courses are complete.

## Features

- One page per topic, built around a step animation you can play, pause, rewind and jump through
- Isometric scenes with real devices: switches with ports and LEDs, routers, laptops, servers and the cables between them
- A real view panel next to the scene: the packet as Wireshark shows it, a terminal, or intermediate values
- Algorithmic topics such as Dijkstra, CRC and CIDR compute their own steps, so you can change the input and watch again
- A worked exam question, a short quiz with explanations, and the book sections each topic comes from
- Works without JavaScript: every step is also rendered as text and a static drawing
- Keyboard controls, screen reader support and reduced motion support

## Screenshots

Screenshots are added with the first finished course.

## Tech Stack

- Astro for static pages
- React and TypeScript for the interactive parts
- A step engine and an isometric SVG drawing layer written for this project
- Zod for content validation, Pagefind for search
- Vitest and Playwright for tests
- Vercel for hosting

## Installation

Installation steps are added with the first code.

## What I Learned

This section is written when the project is complete.

## License

The code is released under the [MIT License](LICENSE). The lesson content, texts and drawings, is released under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
