---
title: 'Demo'
slug: 'demo'
date: 2024-06-22
draft: true
description: 'This is a demo article. Checking <tags>.'
---

Welcome to my first article. This is a simple example of how to write content in Markdown with components.

## Markdown with components

Articles are plain Markdown. Components use MDX-style tags on their own line, so you can:

- Write regular markdown
- Place Effect UI components with `<Counter />`
- Pass props as strings or `{JSON}`

### Example Code Block

#### Javascript

```javascript
console.log('Hello from Markdown!')
```

#### Go

```go
import "fmt"

func main() {
    fmt.Println("yo")
}
```

Feel free to explore more articles on this site!

### Effect UI components

Mounted in the browser:

<Counter />

With props, across several lines:

<Counter
  initial={5}
/>

With a negative start:

<Counter initial={-3} />

### Math

$$
\frac{d}{dx}e^x = e^x
$$

Inline: Euler's identity is $e^{i\pi} + 1 = 0$.

## Youtube Embed

https://www.youtube.com/watch?v=AE4wxt70aUM

## Twitter Embed

https://x.com/vikhyatk/status/1915356257164419168

## Blockquote

> But narrow banking pops up elsewhere. One important modern form is _stablecoins_. A stablecoin is a crypto form of banking: You deposit dollars with a stablecoin issuer, it gives you back tokens entitling you to get your dollars back, and meanwhile it does whatever it wants with the dollars. In the unregulated early days of crypto, “whatever it wants” could be [quite spicy indeed](https://www.bloomberg.com/opinion/articles/2019-04-26/things-got-weird-for-stablecoin-tether), but these days [stablecoins are a big business](https://www.bloomberg.com/opinion/newsletters/2025-04-02/stablecoins-are-growing-up?srnd=undefined) and there is something of a norm of parking the deposits in very safe short-term dollar-denominated assets, ideally Treasury bills or reverse repos or a BlackRock money market fund. If you launched a new stablecoin today and said “we will take your dollars and use them to make loans to emerging crypto entrepreneurs,” you’d have a hard time competing with the big incumbent stablecoins that say “we will take your dollars and use them to buy Treasury bills.” (Especially if, like most stablecoins, you didn’t pay interest.)

## Images

![Image](../../images/nvim_scratch.png)
